package in.localshop.os.subscriptions;

import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import java.util.function.Supplier;
import in.localshop.os.audit.AuditEventService;
import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.tenancy.*;
import org.springframework.dao.DuplicateKeyException;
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
public class SubscriptionService {
    private final JdbcTemplate jdbc; private final TenantContextHolder contexts; private final TenantDatabaseContext database;
    private final TransactionTemplate tx; private final PermissionAuthorization permissions; private final AuditEventService audit; private final Clock clock;
    public SubscriptionService(JdbcTemplate jdbc,TenantContextHolder contexts,TenantDatabaseContext database,
            PlatformTransactionManager manager,PermissionAuthorization permissions,AuditEventService audit,Clock clock){
        this.jdbc=jdbc;this.contexts=contexts;this.database=database;this.tx=new TransactionTemplate(manager);this.permissions=permissions;this.audit=audit;this.clock=clock;
    }

    public List<SubscriptionPlanView> activePlans(){
        userId(); return tx.execute(s->inContext(null,null,TenantActorScope.PUBLIC,()->plans(false)));
    }
    public List<SubscriptionPlanView> adminPlans(){
        requireAdmin("platform.plans.manage"); UUID actor=userId();
        return tx.execute(s->inContext(actor,null,TenantActorScope.PLATFORM_ADMIN,()->plans(true)));
    }
    public SubscriptionPlanView createPlan(SubscriptionPlanRequest request){
        requireAdmin("platform.plans.manage"); UUID actor=userId();
        return tx.execute(s->inContext(actor,null,TenantActorScope.PLATFORM_ADMIN,()->{
            jdbc.queryForObject("SELECT pg_advisory_xact_lock(hashtextextended(?,0))",Object.class,request.code());
            Integer version=jdbc.queryForObject("SELECT COALESCE(MAX(version),0)+1 FROM subscription_plans WHERE code=?",Integer.class,request.code());
            UUID id=UUID.randomUUID(); Timestamp now=Timestamp.from(clock.instant());
            jdbc.update("UPDATE subscription_plans SET is_active=FALSE,updated_at=? WHERE code=? AND is_active",now,request.code());
            jdbc.update("INSERT INTO subscription_plans(id,code,version,name,description,billing_interval,price_minor,grace_days,is_active,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,TRUE,?,?,?)",
                    id,request.code(),version,request.name().trim(),clean(request.description()),request.billingInterval().name(),request.priceMinor(),request.graceDays(),actor,now,now);
            audit.recordCurrent("subscription.plan.created","subscription_plan",id.toString(),Map.of("code",request.code(),"version",version));
            return new SubscriptionPlanView(id,request.code(),version,request.name().trim(),clean(request.description()),request.billingInterval(),request.priceMinor(),"INR",request.graceDays(),true);
        }));
    }
    public SubscriptionPlanView deactivatePlan(UUID id){
        requireAdmin("platform.plans.manage"); UUID actor=userId();
        return tx.execute(s->inContext(actor,null,TenantActorScope.PLATFORM_ADMIN,()->{
            int n=jdbc.update("UPDATE subscription_plans SET is_active=FALSE,updated_at=? WHERE id=? AND is_active",Timestamp.from(clock.instant()),id);
            if(n!=1) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Active subscription plan not found.");
            audit.recordCurrent("subscription.plan.deactivated","subscription_plan",id.toString(),Map.of());
            return plan(id);
        }));
    }
    public SubscriptionView current(UUID tenant){
        requireTenant("tenant.subscriptions.read",tenant); UUID actor=userId();
        return tx.execute(s->inContext(actor,tenant,TenantActorScope.SELLER,()->{
            List<SubscriptionView> rows=jdbc.query("SELECT s.id,s.tenant_id,s.plan_id,p.name,s.status,s.current_period_start,s.current_period_end,s.grace_period_end,s.cancel_at_period_end FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=? AND s.status IN ('PENDING_PAYMENT','ACTIVE','PAST_DUE','GRACE') ORDER BY s.created_at DESC LIMIT 1",
                    (r,n)->subscription(r),tenant);
            if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No current subscription.");return rows.getFirst();
        }));
    }
    public List<SubscriptionInvoiceView> invoices(UUID tenant){
        requireTenant("tenant.subscriptions.read",tenant); UUID actor=userId();
        return tx.execute(s->inContext(actor,tenant,TenantActorScope.SELLER,()->jdbc.query("SELECT id,invoice_number,plan_name_snapshot,billing_interval_snapshot,period_start,period_end,amount_minor,currency,status,issued_at,due_at,paid_at FROM subscription_invoices WHERE tenant_id=? ORDER BY issued_at DESC,id DESC LIMIT 100",
                (r,n)->invoice(r),tenant)));
    }
    public SubscriptionView subscribe(UUID tenant,SubscriptionRequest request){
        requireTenant("tenant.subscriptions.manage",tenant); UUID actor=userId();
        try{return tx.execute(s->inContext(actor,tenant,TenantActorScope.SELLER,()->{
            SubscriptionPlanView plan=activePlan(request.planId()); Instant start=clock.instant();
            Instant end=periodEnd(start,plan.billingInterval()); Instant grace=end.plus(Duration.ofDays(plan.graceDays()));
            UUID id=UUID.randomUUID(); Timestamp issued=Timestamp.from(start),due=Timestamp.from(start.plus(Duration.ofDays(Math.max(1,plan.graceDays()))));
            jdbc.update("INSERT INTO subscriptions(id,tenant_id,plan_id,status,current_period_start,current_period_end,grace_period_end,created_at,updated_at) VALUES(?,?,?,'PENDING_PAYMENT',?,?,?,?,?)",
                    id,tenant,plan.id(),Timestamp.from(start),Timestamp.from(end),Timestamp.from(grace),issued,issued);
            long sequence=jdbc.queryForObject("SELECT nextval('subscription_invoice_number_seq')",Long.class);
            String number="LSOS-"+start.atZone(ZoneOffset.UTC).getYear()+"-"+String.format(Locale.ROOT,"%08d",sequence);
            jdbc.update("INSERT INTO subscription_invoices(id,tenant_id,subscription_id,invoice_number,plan_name_snapshot,billing_interval_snapshot,period_start,period_end,amount_minor,currency,status,issued_at,due_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,'INR','OPEN',?,?,?)",
                    UUID.randomUUID(),tenant,id,number,plan.name(),plan.billingInterval().name(),Timestamp.from(start),Timestamp.from(end),plan.priceMinor(),issued,due,issued);
            audit.recordCurrent("subscription.created","subscription",id.toString(),Map.of("planId",plan.id().toString(),"status","PENDING_PAYMENT"));
            return new SubscriptionView(id,tenant,plan.id(),plan.name(),"PENDING_PAYMENT",start,end,grace,false);
        }));}catch(DuplicateKeyException e){throw new ResponseStatusException(HttpStatus.CONFLICT,"A pending or active subscription already exists for this shop.");}
    }
    public List<SubscriptionInvoiceView> adminInvoices(UUID tenant,int limit){
        if(limit<1||limit>100)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"limit must be 1–100.");
        requireAdmin("platform.invoices.read");UUID actor=userId();
        return tx.execute(s->inContext(actor,null,TenantActorScope.PLATFORM_ADMIN,()->jdbc.query("SELECT id,invoice_number,plan_name_snapshot,billing_interval_snapshot,period_start,period_end,amount_minor,currency,status,issued_at,due_at,paid_at FROM subscription_invoices WHERE (?::UUID IS NULL OR tenant_id=?) ORDER BY issued_at DESC,id DESC LIMIT ?",
                (r,n)->invoice(r),tenant,tenant,limit)));
    }

    private List<SubscriptionPlanView> plans(boolean includeInactive){return jdbc.query("SELECT id,code,version,name,description,billing_interval,price_minor,currency,grace_days,is_active FROM subscription_plans WHERE (? OR is_active) ORDER BY code,version DESC",(r,n)->planView(r),includeInactive);}
    private SubscriptionPlanView activePlan(UUID id){List<SubscriptionPlanView> rows=jdbc.query("SELECT id,code,version,name,description,billing_interval,price_minor,currency,grace_days,is_active FROM subscription_plans WHERE id=? AND is_active",(r,n)->planView(r),id);if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Active subscription plan not found.");return rows.getFirst();}
    private SubscriptionPlanView plan(UUID id){return jdbc.queryForObject("SELECT id,code,version,name,description,billing_interval,price_minor,currency,grace_days,is_active FROM subscription_plans WHERE id=?",(r,n)->planView(r),id);}
    private static SubscriptionPlanView planView(java.sql.ResultSet r)throws java.sql.SQLException{return new SubscriptionPlanView(r.getObject("id",UUID.class),r.getString("code"),r.getInt("version"),r.getString("name"),r.getString("description"),BillingInterval.valueOf(r.getString("billing_interval")),r.getLong("price_minor"),r.getString("currency"),r.getInt("grace_days"),r.getBoolean("is_active"));}
    private static SubscriptionView subscription(java.sql.ResultSet r)throws java.sql.SQLException{return new SubscriptionView(r.getObject("id",UUID.class),r.getObject("tenant_id",UUID.class),r.getObject("plan_id",UUID.class),r.getString("name"),r.getString("status"),r.getTimestamp("current_period_start").toInstant(),r.getTimestamp("current_period_end").toInstant(),r.getTimestamp("grace_period_end")==null?null:r.getTimestamp("grace_period_end").toInstant(),r.getBoolean("cancel_at_period_end"));}
    private static SubscriptionInvoiceView invoice(java.sql.ResultSet r)throws java.sql.SQLException{return new SubscriptionInvoiceView(r.getObject("id",UUID.class),r.getString("invoice_number"),r.getString("plan_name_snapshot"),BillingInterval.valueOf(r.getString("billing_interval_snapshot")),r.getTimestamp("period_start").toInstant(),r.getTimestamp("period_end").toInstant(),r.getLong("amount_minor"),r.getString("currency"),r.getString("status"),r.getTimestamp("issued_at").toInstant(),r.getTimestamp("due_at").toInstant(),r.getTimestamp("paid_at")==null?null:r.getTimestamp("paid_at").toInstant());}
    private void requireTenant(String p,UUID t){if(!permissions.hasTenant(SecurityContextHolder.getContext().getAuthentication(),t,p))throw new AccessDeniedException("Tenant subscription permission required.");}
    private void requireAdmin(String p){if(!permissions.hasAdminPermission(SecurityContextHolder.getContext().getAuthentication(),p))throw new AccessDeniedException("MFA-protected platform permission required.");}
    private UUID userId(){Authentication a=SecurityContextHolder.getContext().getAuthentication();if(a==null||!(a.getPrincipal() instanceof Jwt jwt))throw new AccessDeniedException("Authenticated user required.");try{return UUID.fromString(jwt.getSubject());}catch(IllegalArgumentException e){throw new AccessDeniedException("Authenticated user required.");}}
    private <T>T inContext(UUID user,UUID tenant,TenantActorScope scope,Supplier<T> action){try(TenantContextHolder.Scope ignored=contexts.install(new TenantExecutionContext(user,tenant,scope))){database.applyCurrent();return action.get();}}
    private static Instant periodEnd(Instant start,BillingInterval interval){ZonedDateTime utc=start.atZone(ZoneOffset.UTC);return (interval==BillingInterval.MONTHLY?utc.plusMonths(1):utc.plusYears(1)).toInstant();}
    private static String clean(String s){return s==null||s.isBlank()?null:s.trim();}
}
