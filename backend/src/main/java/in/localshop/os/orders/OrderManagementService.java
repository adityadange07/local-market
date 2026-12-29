package in.localshop.os.orders;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.*;
import java.util.function.Supplier;

import in.localshop.os.audit.AuditEventService;
import in.localshop.os.notifications.NotificationEventService;
import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.tenancy.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OrderManagementService {
    private final JdbcTemplate jdbc;
    private final TenantContextHolder contexts;
    private final TenantDatabaseContext database;
    private final TransactionTemplate tx;
    private final PermissionAuthorization permissions;
    private final AuditEventService audit;
    private final Clock clock;
    private final NotificationEventService notificationEvents;

    public OrderManagementService(JdbcTemplate jdbc, TenantContextHolder contexts, TenantDatabaseContext database,
            PlatformTransactionManager manager, PermissionAuthorization permissions, AuditEventService audit, Clock clock,
            NotificationEventService notificationEvents) {
        this.jdbc=jdbc; this.contexts=contexts; this.database=database; this.tx=new TransactionTemplate(manager);
        this.permissions=permissions; this.audit=audit; this.clock=clock; this.notificationEvents=notificationEvents;
    }

    public OrderPage sellerList(UUID tenant, OrderStatus status, int offset, int limit) {
        validatePage(offset,limit); requireTenant("tenant.orders.read",tenant);
        return tx.execute(s -> inContext(userId(),tenant,TenantActorScope.SELLER,() -> {
            String sql="SELECT id FROM orders WHERE tenant_id=?"+(status==null?"":" AND status=?")+
                    " ORDER BY created_at DESC,id DESC OFFSET ? LIMIT ?";
            List<UUID> ids=status==null?jdbc.query(sql,(r,n)->r.getObject(1,UUID.class),tenant,offset,limit+1):
                    jdbc.query(sql,(r,n)->r.getObject(1,UUID.class),tenant,status.name(),offset,limit+1);
            return page(ids,offset,limit);
        }));
    }

    public OrderPage customerList(int offset,int limit) {
        validatePage(offset,limit); UUID user=userId();
        if(!permissions.hasGlobal(SecurityContextHolder.getContext().getAuthentication(),"customer.orders.read_own"))
            throw new AccessDeniedException("Customer order permission required.");
        return tx.execute(s -> inContext(user,null,TenantActorScope.CUSTOMER,() -> {
            List<UUID> ids=jdbc.query("SELECT id FROM orders WHERE customer_id=? ORDER BY created_at DESC,id DESC OFFSET ? LIMIT ?",
                    (r,n)->r.getObject(1,UUID.class),user,offset,limit+1);
            return page(ids,offset,limit);
        }));
    }

    public OrderDetailView sellerDetail(UUID tenant,UUID order) {
        requireTenant("tenant.orders.read",tenant);
        return tx.execute(s -> inContext(userId(),tenant,TenantActorScope.SELLER,() -> detail(tenant,order)));
    }

    public OrderDetailView customerDetail(UUID order) {
        UUID user=userId();
        if(!permissions.hasGlobal(SecurityContextHolder.getContext().getAuthentication(),"customer.orders.read_own"))
            throw new AccessDeniedException("Customer order permission required.");
        return tx.execute(s -> inContext(user,null,TenantActorScope.CUSTOMER,() -> detail(null,order)));
    }

    public OrderDetailView transition(UUID tenant,UUID order,OrderTransitionRequest request) {
        requireTenant("tenant.orders.manage",tenant); UUID actor=userId();
        return tx.execute(s -> inContext(actor,tenant,TenantActorScope.SELLER,() -> {
            Current current=current(tenant,order,true);
            OrderStatus target=request.targetStatus();
            if(!allowed(current.status,target,current.fulfillment))
                throw new ResponseStatusException(HttpStatus.CONFLICT,"Order status transition is not allowed.");
            Timestamp now=Timestamp.from(clock.instant());
            String nextVersionSql="UPDATE orders SET status=?,version=version+1,updated_at=? WHERE id=? AND tenant_id=? AND version=? AND status=?";
            int changed=jdbc.update(nextVersionSql,target.name(),now,order,tenant,request.expectedVersion(),current.status.name());
            if(changed!=1) throw new ResponseStatusException(HttpStatus.CONFLICT,"Order changed; refresh and retry.");
            if(target==OrderStatus.REJECTED) releaseReservations(tenant,order);
            if(target==OrderStatus.COMPLETED) consumeReservations(tenant,order,actor,now);
            String note=request.note()==null||request.note().isBlank()?defaultNote(target):request.note().trim();
            jdbc.update("INSERT INTO order_status_history(id,tenant_id,order_id,status,actor_user_id,note,created_at) VALUES(?,?,?,?,?,?,?)",
                    UUID.randomUUID(),tenant,order,target.name(),actor,note,now);
            // Status changes are authorized as the seller, while the notification
            // fan-out writes an owner-scoped customer inbox entry and outbox row.
            // Use the trusted transactional notification scope for that write.
            TenantExecutionContext notificationContext = new TenantExecutionContext(
                    actor, tenant, TenantActorScope.SYSTEM);
            try (TenantContextHolder.Scope ignored = contexts.install(notificationContext)) {
                database.applyCurrent();
                notificationEvents.orderStatusChanged(tenant,order,current.customer,target.name(),request.expectedVersion()+1);
            }
            audit.recordCurrent("order.status.changed","order",order.toString(),Map.of("from",current.status.name(),"to",target.name()));
            return detail(tenant,order);
        }));
    }

    private void releaseReservations(UUID tenant,UUID order) {
        int released=jdbc.update("UPDATE inventory i SET reserved_quantity=i.reserved_quantity-x.quantity,updated_at=? FROM " +
                "(SELECT product_variant_id,SUM(quantity)::INTEGER quantity FROM order_items WHERE tenant_id=? AND order_id=? GROUP BY product_variant_id) x " +
                "WHERE i.tenant_id=? AND i.product_variant_id=x.product_variant_id AND i.reserved_quantity>=x.quantity",
                Timestamp.from(clock.instant()),tenant,order,tenant);
        int expected=jdbc.queryForObject("SELECT count(*) FROM (SELECT product_variant_id FROM order_items WHERE tenant_id=? AND order_id=? GROUP BY product_variant_id) q",Integer.class,tenant,order);
        if(released!=expected) throw new ResponseStatusException(HttpStatus.CONFLICT,"Reserved inventory is inconsistent; contact support.");
    }

    private void consumeReservations(UUID tenant,UUID order,UUID actor,Timestamp now) {
        List<StockLine> lines=jdbc.query("SELECT i.product_variant_id,SUM(i.quantity)::INTEGER quantity " +
                "FROM order_items i " +
                "WHERE i.tenant_id=? AND i.order_id=? GROUP BY i.product_variant_id ORDER BY i.product_variant_id",
                (r,n)->new StockLine(r.getObject(1,UUID.class),r.getInt(2)),tenant,order);
        for(StockLine line:lines) {
            int onHand=jdbc.queryForObject("SELECT quantity_on_hand FROM inventory WHERE tenant_id=? AND product_variant_id=? FOR UPDATE",Integer.class,tenant,line.variant);
            int count=jdbc.update("UPDATE inventory SET quantity_on_hand=quantity_on_hand-?,reserved_quantity=reserved_quantity-?,updated_at=? " +
                    "WHERE tenant_id=? AND product_variant_id=? AND quantity_on_hand>=? AND reserved_quantity>=?",
                    line.quantity,line.quantity,now,tenant,line.variant,line.quantity,line.quantity);
            if(count!=1) throw new ResponseStatusException(HttpStatus.CONFLICT,"Reserved inventory is inconsistent; contact support.");
            jdbc.update("INSERT INTO stock_movements(id,tenant_id,product_variant_id,movement_type,quantity_delta,quantity_before,quantity_after,reason,created_by,created_at) " +
                    "VALUES(?,?,?,'SALE',?,?,?,?,?,?)",UUID.randomUUID(),tenant,line.variant,-line.quantity,onHand,onHand-line.quantity,
                    "Fulfilled order",actor,now);
        }
    }

    private OrderPage page(List<UUID> ids,int offset,int limit) {
        boolean more=ids.size()>limit; List<UUID> chosen=more?ids.subList(0,limit):ids;
        return new OrderPage(chosen.stream().map(id->detail(null,id)).toList(),offset,limit,more);
    }

    private OrderDetailView detail(UUID tenant,UUID id) {
        String tenantClause=tenant==null?"":" AND o.tenant_id=?";
        List<Base> rows=tenant==null?jdbc.query("SELECT o.tenant_id,o.version,o.status,o.fulfillment_method,o.subtotal_minor,o.created_at,s.slug,s.display_name,p.method,p.status AS payment_status,p.seller_upi_vpa,p.seller_payee_name FROM orders o JOIN stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id JOIN payment_records p ON p.order_id=o.id AND p.tenant_id=o.tenant_id WHERE o.id=?",
                (r,n)->base(r),id):jdbc.query("SELECT o.tenant_id,o.version,o.status,o.fulfillment_method,o.subtotal_minor,o.created_at,s.slug,s.display_name,p.method,p.status AS payment_status,p.seller_upi_vpa,p.seller_payee_name FROM orders o JOIN stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id JOIN payment_records p ON p.order_id=o.id AND p.tenant_id=o.tenant_id WHERE o.id=?"+tenantClause,
                (r,n)->base(r),id,tenant);
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Order not found."); Base b=rows.getFirst();
        List<OrderItemView> items=jdbc.query("SELECT product_variant_id,product_name_snapshot,variant_name_snapshot,quantity,unit_price_minor,line_total_minor FROM order_items WHERE order_id=? ORDER BY id",
                (r,n)->new OrderItemView(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getInt(4),r.getLong(5),r.getLong(6)),id);
        List<String> addresses=jdbc.query("SELECT concat_ws(', ',address_line1,address_line2,locality,city,state,postal_code) FROM order_address_snapshots WHERE order_id=?",(r,n)->r.getString(1),id);
        List<OrderStatusEventView> history=jdbc.query("SELECT status,note,created_at FROM order_status_history WHERE order_id=? ORDER BY created_at,id",
                (r,n)->new OrderStatusEventView(OrderStatus.valueOf(r.getString(1)),r.getString(2),r.getTimestamp(3).toInstant()),id);
        OrderView order=new OrderView(id,b.status,b.slug,b.name,FulfillmentMethod.valueOf(b.fulfillment),OrderPaymentMethod.valueOf(b.method),
                b.paymentStatus,b.total,b.vpa,b.payee,addresses.isEmpty()?null:addresses.getFirst(),items,b.created);
        return new OrderDetailView(order,b.version,history);
    }

    private Current current(UUID tenant,UUID order,boolean lock) {
        List<Current> rows=jdbc.query("SELECT status,fulfillment_method,customer_id FROM orders WHERE tenant_id=? AND id=?"+(lock?" FOR UPDATE":""),
                (r,n)->new Current(OrderStatus.valueOf(r.getString(1)),FulfillmentMethod.valueOf(r.getString(2)),r.getObject(3,UUID.class)),tenant,order);
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Order not found."); return rows.getFirst();
    }

    private static boolean allowed(OrderStatus from,OrderStatus to,FulfillmentMethod method) {
        return switch(from) {
            case PENDING_SELLER_ACCEPTANCE -> to==OrderStatus.ACCEPTED||to==OrderStatus.REJECTED;
            case ACCEPTED -> to==OrderStatus.PREPARING;
            case PREPARING -> to==OrderStatus.READY;
            case READY -> method==FulfillmentMethod.PICKUP?to==OrderStatus.COMPLETED:to==OrderStatus.OUT_FOR_DELIVERY;
            case OUT_FOR_DELIVERY -> to==OrderStatus.COMPLETED;
            default -> false;
        };
    }
    private static String defaultNote(OrderStatus s) { return switch(s) { case ACCEPTED->"Order accepted"; case REJECTED->"Order rejected"; case PREPARING->"Preparation started"; case READY->"Order ready"; case OUT_FOR_DELIVERY->"Order dispatched"; case COMPLETED->"Order completed"; default->s.name(); }; }
    private void requireTenant(String permission,UUID tenant) { if(!permissions.hasTenant(SecurityContextHolder.getContext().getAuthentication(),tenant,permission)) throw new AccessDeniedException("Tenant order permission required."); }
    private static void validatePage(int offset,int limit) { if(offset<0||offset>10000||limit<1||limit>100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"offset must be 0–10000 and limit must be 1–100."); }
    private UUID userId() { Authentication a=SecurityContextHolder.getContext().getAuthentication(); if(a==null||!(a.getPrincipal() instanceof Jwt jwt)) throw new AccessDeniedException("Authenticated user required."); try{return UUID.fromString(jwt.getSubject());}catch(IllegalArgumentException e){throw new AccessDeniedException("Authenticated user required.");} }
    private <T>T inContext(UUID user,UUID tenant,TenantActorScope scope,Supplier<T> action) { try(TenantContextHolder.Scope ignored=contexts.install(new TenantExecutionContext(user,tenant,scope))) { database.applyCurrent(); return action.get(); } }
    private static Base base(java.sql.ResultSet r) throws java.sql.SQLException { return new Base(r.getObject("tenant_id",UUID.class),r.getLong("version"),OrderStatus.valueOf(r.getString("status")).name(),r.getString("fulfillment_method"),r.getLong("subtotal_minor"),r.getTimestamp("created_at").toInstant(),r.getString("slug"),r.getString("display_name"),r.getString("method"),r.getString("payment_status"),r.getString("seller_upi_vpa"),r.getString("seller_payee_name")); }
    private record Current(OrderStatus status,FulfillmentMethod fulfillment,UUID customer){}
    private record StockLine(UUID variant,int quantity){}
    private record Base(UUID tenant,long version,String status,String fulfillment,long total,java.time.Instant created,String slug,String name,String method,String paymentStatus,String vpa,String payee){}
}
