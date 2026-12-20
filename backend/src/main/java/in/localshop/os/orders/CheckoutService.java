package in.localshop.os.orders;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import java.util.function.Supplier;

import in.localshop.os.audit.AuditEventService;
import in.localshop.os.notifications.NotificationEventService;
import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.tenancy.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CheckoutService {
    private final JdbcTemplate jdbc;
    private final TenantContextHolder contexts;
    private final TenantDatabaseContext database;
    private final TransactionTemplate tx;
    private final PermissionAuthorization permissions;
    private final AuditEventService audit;
    private final Clock clock;
    private final NotificationEventService notificationEvents;

    public CheckoutService(JdbcTemplate jdbc, TenantContextHolder contexts, TenantDatabaseContext database,
            PlatformTransactionManager manager, PermissionAuthorization permissions, AuditEventService audit, Clock clock,
            NotificationEventService notificationEvents) {
        this.jdbc=jdbc; this.contexts=contexts; this.database=database; this.tx=new TransactionTemplate(manager);
        this.permissions=permissions; this.audit=audit; this.clock=clock; this.notificationEvents=notificationEvents;
    }

    @PreAuthorize("@permissionAuthorization.hasGlobal(authentication, 'customer.orders.create')")
    public OrderView checkout(CheckoutRequest request, String idempotencyKey) {
        UUID user=userId();
        if (!permissions.hasGlobal(SecurityContextHolder.getContext().getAuthentication(), "customer.orders.create"))
            throw new AccessDeniedException("Customer order permission required.");
        if (idempotencyKey==null || !idempotencyKey.matches("[A-Za-z0-9._:-]{8,128}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A valid Idempotency-Key header is required.");
        String fingerprint=fingerprint(request);
        try { return tx.execute(s -> inContext(user,null,() -> {
            jdbc.queryForObject("SELECT pg_advisory_xact_lock(hashtextextended(?,0))",Object.class,user.toString());
            List<UUID> prior=jdbc.query("SELECT id FROM orders WHERE customer_id=? AND idempotency_key=?",
                    (r,n)->r.getObject(1,UUID.class),user,idempotencyKey);
            if(!prior.isEmpty()) {
                String priorFingerprint=jdbc.queryForObject("SELECT request_fingerprint FROM orders WHERE id=?",String.class,prior.getFirst());
                if(!fingerprint.equals(priorFingerprint)) throw conflict("Idempotency key was already used for a different checkout.");
                return loadOrder(prior.getFirst());
            }
            List<Cart> carts=jdbc.query("SELECT id,tenant_id,store_id FROM carts WHERE customer_id=? AND status='ACTIVE' FOR UPDATE",
                    (r,n)->new Cart(r.getObject("id",UUID.class),r.getObject("tenant_id",UUID.class),r.getObject("store_id",UUID.class)),user);
            if(carts.isEmpty()) throw conflict("The cart is empty.");
            Cart cart=carts.getFirst();
            return inContext(user,cart.tenant,() -> createOrder(user,cart,request,idempotencyKey,fingerprint));
        })); }
        catch(DuplicateKeyException e) { throw conflict("Checkout was already submitted; retry with the same idempotency key."); }
    }

    private OrderView createOrder(UUID user,Cart cart,CheckoutRequest req,String key,String fingerprint) {
        List<Shop> shops=jdbc.query("SELECT s.slug,s.display_name,f.delivery_enabled,f.pickup_enabled,f.delivery_radius_meters,"
                +"f.minimum_order_minor,ps.upi_vpa,ps.payee_name FROM stores s JOIN tenants t ON t.id=s.tenant_id "
                +"JOIN store_fulfillment_settings f ON f.tenant_id=s.tenant_id AND f.store_id=s.id "
                +"LEFT JOIN store_payment_settings ps ON ps.tenant_id=s.tenant_id AND ps.store_id=s.id "
                +"WHERE s.id=? AND s.tenant_id=? AND s.status='PUBLISHED' AND t.status='APPROVED'",
                (r,n)->new Shop(r.getString(1),r.getString(2),r.getBoolean(3),r.getBoolean(4),
                        (Integer)r.getObject(5),r.getLong(6),r.getString(7),r.getString(8)),cart.store,cart.tenant);
        if(shops.isEmpty()) throw conflict("Shop is no longer available."); Shop shop=shops.getFirst();
        if(req.fulfillmentMethod()==FulfillmentMethod.DELIVERY && !shop.delivery) throw conflict("Shop does not offer delivery.");
        if(req.fulfillmentMethod()==FulfillmentMethod.PICKUP && !shop.pickup) throw conflict("Shop does not offer pickup.");
        if(req.paymentMethod()==OrderPaymentMethod.UPI_DIRECT && (shop.vpa==null || shop.vpa.isBlank()))
            throw conflict("Shop has not configured direct UPI payment.");
        Address address=req.addressId()==null?null:loadAddress(user,cart,req.addressId(),shop);
        Integer cartCount=jdbc.queryForObject("SELECT count(*) FROM cart_items WHERE tenant_id=? AND cart_id=?",Integer.class,cart.tenant,cart.id);
        List<Line> lines=jdbc.query("SELECT v.id AS variant_id,p.slug,p.name,v.variant_code,v.name AS variant_name,ci.quantity,"
                +"COALESCE(v.price_minor,p.price_minor) AS unit_price,inv.quantity_on_hand,inv.reserved_quantity "
                +"FROM cart_items ci JOIN product_variants v ON v.id=ci.product_variant_id AND v.tenant_id=ci.tenant_id "
                +"JOIN products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id "
                +"JOIN categories c ON c.id=p.category_id JOIN inventory inv ON inv.tenant_id=v.tenant_id AND inv.product_variant_id=v.id "
                +"WHERE ci.tenant_id=? AND ci.cart_id=? AND v.is_active AND p.status='PUBLISHED' AND c.is_active "
                +"AND p.store_id=? ORDER BY v.id FOR UPDATE OF inv",
                (r,n)->new Line(r.getObject("variant_id",UUID.class),r.getString("slug"),r.getString("name"),
                        r.getString("variant_code"),r.getString("variant_name"),r.getInt("quantity"),r.getLong("unit_price"),
                        r.getInt("quantity_on_hand"),r.getInt("reserved_quantity")),cart.tenant,cart.id,cart.store);
        if(lines.isEmpty() || lines.size()!=cartCount) throw conflict("Cart contains an unavailable product.");
        long subtotal=0;
        for(Line line:lines) {
            if(line.quantity>line.onHand-line.reserved) throw conflict("Available stock changed; review your cart.");
            try { subtotal=Math.addExact(subtotal,Math.multiplyExact(line.price,line.quantity)); }
            catch(ArithmeticException e) { throw conflict("Order total exceeds the supported amount."); }
        }
        if(subtotal<shop.minimum) throw conflict("Order is below the shop minimum.");
        Instant now=clock.instant(); UUID order=UUID.randomUUID();
        jdbc.update("INSERT INTO orders(id,tenant_id,store_id,customer_id,cart_id,idempotency_key,request_fingerprint,status,"
                +"fulfillment_method,subtotal_minor,total_minor,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'PENDING_SELLER_ACCEPTANCE',?,?,?, ?,?)",
                order,cart.tenant,cart.store,user,cart.id,key,fingerprint,req.fulfillmentMethod().name(),subtotal,subtotal,Timestamp.from(now),Timestamp.from(now));
        for(Line line:lines) {
            jdbc.update("INSERT INTO order_items(id,tenant_id,order_id,product_variant_id,product_slug_snapshot,product_name_snapshot,"
                    +"variant_code_snapshot,variant_name_snapshot,quantity,unit_price_minor,line_total_minor,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    UUID.randomUUID(),cart.tenant,order,line.variant,line.slug,line.product,line.code,line.variantName,line.quantity,
                    line.price,Math.multiplyExact(line.price,line.quantity),Timestamp.from(now));
            int changed=jdbc.update("UPDATE inventory SET reserved_quantity=reserved_quantity+?,updated_at=? "
                    +"WHERE tenant_id=? AND product_variant_id=? AND quantity_on_hand-reserved_quantity>=?",
                    line.quantity,Timestamp.from(now),cart.tenant,line.variant,line.quantity);
            if(changed!=1) throw conflict("Available stock changed; review your cart.");
        }
        if(address!=null) jdbc.update("INSERT INTO order_address_snapshots(tenant_id,order_id,recipient_name,recipient_phone,address_line1,"
                +"address_line2,landmark,locality,city,state,postal_code,location) VALUES(?,?,?,?,?,?,?,?,?,?,?,"
                +"CASE WHEN CAST(? AS DOUBLE PRECISION) IS NULL OR CAST(? AS DOUBLE PRECISION) IS NULL "
                +"THEN NULL ELSE ST_SetSRID(ST_MakePoint(?,?),4326)::geography END)",
                cart.tenant,order,address.name,address.phone,address.line1,address.line2,address.landmark,address.locality,
                address.city,address.state,address.postal,address.longitude,address.latitude,address.longitude,address.latitude);
        String paymentStatus=req.paymentMethod()==OrderPaymentMethod.UPI_DIRECT?"AWAITING_DIRECT_PAYMENT":"PAY_ON_DELIVERY";
        jdbc.update("INSERT INTO payment_records(id,tenant_id,order_id,method,status,amount_minor,seller_upi_vpa,seller_payee_name,platform_collected,created_at) "
                +"VALUES(?,?,?,?,?,?,?, ?,FALSE,?)",UUID.randomUUID(),cart.tenant,order,req.paymentMethod().name(),paymentStatus,
                subtotal,req.paymentMethod()==OrderPaymentMethod.UPI_DIRECT?shop.vpa:null,
                req.paymentMethod()==OrderPaymentMethod.UPI_DIRECT?shop.payee:null,Timestamp.from(now));
        jdbc.update("INSERT INTO order_status_history(id,tenant_id,order_id,status,actor_user_id,note,created_at) "
                +"VALUES(?,?,?,'PENDING_SELLER_ACCEPTANCE',?, 'Order placed',?)",UUID.randomUUID(),cart.tenant,order,user,Timestamp.from(now));
        jdbc.update("UPDATE carts SET status='ORDERED',updated_at=? WHERE id=? AND customer_id=?",Timestamp.from(now),cart.id,user);
        // Notification fan-out is a trusted transactional system write; the
        // customer actor may create the order but cannot write tenant inbox rows.
        TenantExecutionContext notificationContext = new TenantExecutionContext(
                user, cart.tenant, TenantActorScope.SYSTEM);
        try (TenantContextHolder.Scope ignored = contexts.install(notificationContext)) {
            database.applyCurrent();
            notificationEvents.orderPlaced(cart.tenant,order);
        }
        audit.recordCurrent("checkout.order.created","order",order.toString(),Map.of("paymentMethod",req.paymentMethod().name(),"totalMinor",subtotal));
        return loadOrder(order);
    }

    private Address loadAddress(UUID user,Cart cart,UUID id,Shop shop) {
        List<Address> rows=jdbc.query("SELECT a.recipient_name,a.recipient_phone,a.address_line1,a.address_line2,a.landmark,a.locality,a.city,a.state,a.postal_code,"
                +"ST_X(a.location::geometry) AS longitude,ST_Y(a.location::geometry) AS latitude,"
                +"(a.location IS NOT NULL AND ST_DWithin(a.location,sa.location,?)) AS within_radius "
                +"FROM customer_addresses a JOIN store_addresses sa ON sa.tenant_id=? AND sa.store_id=? "
                +"WHERE a.id=? AND a.user_id=? AND a.deleted_at IS NULL",(r,n)->new Address(r.getString("recipient_name"),
                r.getString("recipient_phone"),r.getString("address_line1"),r.getString("address_line2"),r.getString("landmark"),
                r.getString("locality"),r.getString("city"),r.getString("state"),r.getString("postal_code"),
                (Double)r.getObject("longitude"),(Double)r.getObject("latitude"),r.getBoolean("within_radius")),
                shop.radius==null?0:shop.radius,cart.tenant,cart.store,id,user);
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Delivery address not found.");
        Address a=rows.getFirst(); if(a.latitude==null||!a.within) throw conflict("Address is outside the shop delivery area."); return a;
    }

    private OrderView loadOrder(UUID id) {
        List<OrderView> rows=jdbc.query("SELECT o.id,o.status,o.fulfillment_method,o.subtotal_minor,o.created_at,s.slug,s.display_name,"
                +"p.method,p.status AS payment_status,p.seller_upi_vpa,p.seller_payee_name FROM orders o "
                +"JOIN stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id JOIN payment_records p ON p.order_id=o.id AND p.tenant_id=o.tenant_id WHERE o.id=?",
                (r,n)->new OrderView(r.getObject("id",UUID.class),r.getString("status"),r.getString("slug"),r.getString("display_name"),
                        FulfillmentMethod.valueOf(r.getString("fulfillment_method")),OrderPaymentMethod.valueOf(r.getString("method")),
                        r.getString("payment_status"),r.getLong("subtotal_minor"),r.getString("seller_upi_vpa"),
                        r.getString("seller_payee_name"),null,List.of(),r.getTimestamp("created_at").toInstant()),id);
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Order not found.");
        OrderView base=rows.getFirst();
        List<OrderItemView> items=jdbc.query("SELECT product_variant_id,product_name_snapshot,variant_name_snapshot,quantity,unit_price_minor,line_total_minor FROM order_items WHERE order_id=? ORDER BY id",
                (r,n)->new OrderItemView(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getInt(4),r.getLong(5),r.getLong(6)),id);
        List<String> address=jdbc.query("SELECT concat_ws(', ',address_line1,address_line2,locality,city,state,postal_code) FROM order_address_snapshots WHERE order_id=?",
                (r,n)->r.getString(1),id);
        return new OrderView(base.id(),base.status(),base.shopSlug(),base.shopName(),base.fulfillmentMethod(),base.paymentMethod(),
                base.paymentStatus(),base.subtotalMinor(),base.sellerUpiVpa(),base.sellerPayeeName(),address.isEmpty()?null:address.getFirst(),items,base.createdAt());
    }

    private String fingerprint(CheckoutRequest r) {
        try { String raw=r.fulfillmentMethod()+"|"+r.addressId()+"|"+r.paymentMethod();
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch(Exception e) { throw new IllegalStateException(e); }
    }
    private UUID userId() { Authentication a=SecurityContextHolder.getContext().getAuthentication();
        if(a==null||!(a.getPrincipal() instanceof Jwt jwt)) throw new AccessDeniedException("Authenticated customer required.");
        try{return UUID.fromString(jwt.getSubject());}catch(IllegalArgumentException e){throw new AccessDeniedException("Authenticated customer required.");} }
    private <T>T inContext(UUID user,UUID tenant,Supplier<T> action) { TenantExecutionContext c=new TenantExecutionContext(user,tenant,TenantActorScope.CUSTOMER);
        try(TenantContextHolder.Scope ignored=contexts.install(c)){database.applyCurrent();return action.get();} }
    private static ResponseStatusException conflict(String m){return new ResponseStatusException(HttpStatus.CONFLICT,m);}
    private record Cart(UUID id,UUID tenant,UUID store){}
    private record Shop(String slug,String name,boolean delivery,boolean pickup,Integer radius,long minimum,String vpa,String payee){}
    private record Line(UUID variant,String slug,String product,String code,String variantName,int quantity,long price,int onHand,int reserved){}
    private record Address(String name,String phone,String line1,String line2,String landmark,String locality,String city,String state,
            String postal,Double longitude,Double latitude,boolean within){}
}
