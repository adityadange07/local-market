package in.localshop.os.subscriptions;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.*;
import java.util.function.Supplier;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.localshop.os.audit.AuditEventService;
import in.localshop.os.identity.PermissionAuthorization;
import in.localshop.os.notifications.NotificationEventService;
import in.localshop.os.tenancy.*;
import org.springframework.beans.factory.annotation.Value;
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
public class SubscriptionPaymentService {
    private final JdbcTemplate jdbc; private final TenantContextHolder contexts; private final TenantDatabaseContext database;
    private final TransactionTemplate tx; private final PermissionAuthorization permissions; private final AuditEventService audit;
    private final Clock clock; private final RazorpayGatewayClient razorpay; private final ObjectMapper mapper; private final String webhookSecret;
    private final NotificationEventService notificationEvents;

    public SubscriptionPaymentService(JdbcTemplate jdbc,TenantContextHolder contexts,TenantDatabaseContext database,
            PlatformTransactionManager manager,PermissionAuthorization permissions,AuditEventService audit,Clock clock,
            RazorpayGatewayClient razorpay,ObjectMapper mapper,NotificationEventService notificationEvents,
            @Value("${localshop.billing.razorpay.webhook-secret:}") String webhookSecret){
        if(!webhookSecret.isBlank()&&webhookSecret.length()<32)throw new IllegalStateException("Razorpay webhook secret must contain at least 32 characters.");
        this.jdbc=jdbc;this.contexts=contexts;this.database=database;this.tx=new TransactionTemplate(manager);
        this.permissions=permissions;this.audit=audit;this.clock=clock;this.razorpay=razorpay;this.mapper=mapper;this.webhookSecret=webhookSecret;this.notificationEvents=notificationEvents;
    }

    public RazorpayOrderView createRazorpayOrder(UUID tenant,UUID invoice,String key){
        requireTenant("tenant.subscriptions.manage",tenant);validateIdempotency(key);UUID actor=userId();
        Intent intent;
        try{intent=tx.execute(s->inContext(actor,tenant,TenantActorScope.SELLER,()->{
            List<Intent> existing=jdbc.query("SELECT id,invoice_id,amount_minor,currency,status,provider_order_id FROM subscription_payment_attempts WHERE tenant_id=? AND idempotency_key=?",
                    (r,n)->new Intent(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getLong(3),r.getString(4),r.getString(5),r.getString(6)),tenant,key);
            if(!existing.isEmpty()){
                Intent old=existing.getFirst();if(!old.invoice.equals(invoice))throw conflict("Idempotency key was reused for a different invoice.");
                if(old.orderId==null)throw conflict("Payment order creation is incomplete; contact support before retrying.");return old;
            }
            InvoiceData data=invoiceForPayment(tenant,invoice);
            List<Intent> pending=jdbc.query("SELECT id,invoice_id,amount_minor,currency,status,provider_order_id FROM subscription_payment_attempts " +
                    "WHERE tenant_id=? AND invoice_id=? AND method='RAZORPAY' AND status IN ('CREATING','PENDING','AUTHORIZED') FOR UPDATE",
                    (r,n)->new Intent(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getLong(3),r.getString(4),r.getString(5),r.getString(6)),tenant,invoice);
            if(!pending.isEmpty()){
                Intent current=pending.getFirst();if(current.orderId==null)throw conflict("Payment order creation is still in progress; retry shortly.");return current;
            }
            assertNoPendingAttempt(invoice);
            UUID id=UUID.randomUUID();Timestamp now=Timestamp.from(clock.instant());
            jdbc.update("INSERT INTO subscription_payment_attempts(id,tenant_id,subscription_id,invoice_id,method,status,amount_minor,currency,idempotency_key,submitted_by,created_at,updated_at) VALUES(?,?,?,?,'RAZORPAY','CREATING',?,?,?,?,?,?)",
                    id,tenant,data.subscription,invoice,data.amount,data.currency,key,actor,now,now);
            return new Intent(id,invoice,data.amount,data.currency,"CREATING",null);
        }));}catch(DuplicateKeyException e){throw conflict("Payment attempt already exists; retry with the same idempotency key.");}
        if(intent.orderId!=null)return new RazorpayOrderView(intent.id,intent.orderId,razorpay.keyId(),intent.amount,intent.currency);
        try{
            RazorpayGatewayClient.GatewayOrder remote=razorpay.createOrder(intent.amount,intent.currency,intent.id.toString(),intent.invoice.toString());
            tx.execute(s->inContext(actor,tenant,TenantActorScope.SELLER,()->{
                int updated=jdbc.update("UPDATE subscription_payment_attempts SET status='PENDING',provider_order_id=?,updated_at=? WHERE id=? AND tenant_id=? AND status='CREATING'",
                        remote.id(),Timestamp.from(clock.instant()),intent.id,tenant);
                if(updated!=1)throw conflict("Payment attempt state changed; retry with the same key.");return null;
            }));
            return new RazorpayOrderView(intent.id,remote.id(),razorpay.keyId(),intent.amount,intent.currency);
        }catch(RuntimeException e){
            tx.execute(s->inContext(actor,tenant,TenantActorScope.SELLER,()->{jdbc.update("UPDATE subscription_payment_attempts SET status='FAILED',updated_at=? WHERE id=? AND tenant_id=? AND status='CREATING'",Timestamp.from(clock.instant()),intent.id,tenant);return null;}));
            throw e;
        }
    }

    public PaymentAttemptView submitManual(UUID tenant,UUID invoice,ManualPaymentRequest request,String key){
        requireTenant("tenant.subscriptions.manage",tenant);validateIdempotency(key);UUID actor=userId();
        try{return tx.execute(s->inContext(actor,tenant,TenantActorScope.SELLER,()->{
            List<PaymentAttemptView> prior=jdbc.query("SELECT id,tenant_id,invoice_id,method,status,amount_minor,currency,manual_reference,provider_order_id,created_at FROM subscription_payment_attempts WHERE tenant_id=? AND idempotency_key=?",
                    (r,n)->attempt(r),tenant,key);
            if(!prior.isEmpty()){if(!prior.getFirst().invoiceId().equals(invoice))throw conflict("Idempotency key was reused for another invoice.");return prior.getFirst();}
            InvoiceData data=invoiceForPayment(tenant,invoice);Timestamp now=Timestamp.from(clock.instant());UUID id=UUID.randomUUID();
            assertNoPendingAttempt(invoice);
            jdbc.update("INSERT INTO subscription_payment_attempts(id,tenant_id,subscription_id,invoice_id,method,status,amount_minor,currency,idempotency_key,manual_reference,submitted_by,created_at,updated_at) VALUES(?,?,?,?,'MANUAL','PENDING',?,?,?,?,?,?,?)",
                    id,tenant,data.subscription,invoice,data.amount,data.currency,key,request.reference().trim(),actor,now,now);
            return new PaymentAttemptView(id,tenant,invoice,"MANUAL","PENDING",data.amount,data.currency,request.reference().trim(),null,now.toInstant());
        }));}catch(DuplicateKeyException e){throw conflict("This payment reference or idempotency key was already submitted.");}
    }

    public PaymentAttemptView currentAttempt(UUID tenant,UUID invoice){
        requireTenant("tenant.subscriptions.read",tenant);UUID actor=userId();
        return tx.execute(s->inContext(actor,tenant,TenantActorScope.SELLER,()->{
            List<PaymentAttemptView> rows=jdbc.query("SELECT id,tenant_id,invoice_id,method,status,amount_minor,currency,manual_reference,provider_order_id,created_at FROM subscription_payment_attempts " +
                    "WHERE tenant_id=? AND invoice_id=? AND status IN ('CREATING','PENDING','AUTHORIZED') ORDER BY created_at DESC LIMIT 1",
                    (r,n)->attempt(r),tenant,invoice);
            if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No pending payment attempt.");return rows.getFirst();
        }));
    }

    public List<PaymentAttemptView> pendingManual(int limit){
        if(limit<1||limit>100)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"limit must be 1–100.");
        requireAdmin("platform.subscription_payments.verify");UUID actor=userId();
        return tx.execute(s->inContext(actor,null,TenantActorScope.PLATFORM_ADMIN,()->jdbc.query(
                "SELECT id,tenant_id,invoice_id,method,status,amount_minor,currency,manual_reference,provider_order_id,created_at FROM subscription_payment_attempts WHERE method='MANUAL' AND status='PENDING' ORDER BY created_at,id LIMIT ?",
                (r,n)->attempt(r),limit)));
    }

    public List<WebhookEventView> webhookEvents(String status,int limit){
        if(limit<1||limit>100||!Set.of("RECEIVED","FAILED","PROCESSED","IGNORED").contains(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid webhook event filter.");
        requireAdmin("platform.subscription_payments.verify");UUID actor=userId();
        return tx.execute(s->inContext(actor,null,TenantActorScope.PLATFORM_ADMIN,()->jdbc.query(
                "SELECT id,provider_event_id,event_type,processing_status,processing_error,received_at,processed_at FROM webhook_events WHERE processing_status=? ORDER BY received_at DESC,id DESC LIMIT ?",
                (r,n)->new WebhookEventView(r.getObject("id",UUID.class),r.getString("provider_event_id"),r.getString("event_type"),r.getString("processing_status"),r.getString("processing_error"),r.getTimestamp("received_at").toInstant(),r.getTimestamp("processed_at")==null?null:r.getTimestamp("processed_at").toInstant()),status,limit)));
    }

    public PaymentAttemptView verifyManual(UUID attemptId,VerifyPaymentRequest request){
        requireAdmin("platform.subscription_payments.verify");UUID actor=userId();
        return tx.execute(s->inContext(actor,null,TenantActorScope.PLATFORM_ADMIN,()->{
            List<LockedAttempt> rows=jdbc.query("SELECT id,tenant_id,subscription_id,invoice_id,method,status,amount_minor,currency,manual_reference FROM subscription_payment_attempts WHERE id=? FOR UPDATE",
                    (r,n)->new LockedAttempt(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getObject(3,UUID.class),r.getObject(4,UUID.class),r.getString(5),r.getString(6),r.getLong(7),r.getString(8),r.getString(9)),attemptId);
            if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Payment attempt not found.");LockedAttempt a=rows.getFirst();
            if(!a.method.equals("MANUAL")||!a.status.equals("PENDING"))throw conflict("Only pending manual payment reports can be reviewed.");
            InvoiceData invoice=invoiceForPaymentAdmin(a.tenant,a.invoice);
            if(invoice.amount!=a.amount||!invoice.currency.equals(a.currency))throw conflict("Payment amount no longer matches the invoice.");
            Timestamp now=Timestamp.from(clock.instant());
            if(request.approved()){
                int changed=jdbc.update("UPDATE subscription_payment_attempts SET status='VERIFIED',verified_by=?,verified_at=?,verification_note=?,updated_at=? WHERE id=? AND status='PENDING'",actor,now,request.reason().trim(),now,a.id);
                if(changed!=1)throw conflict("Payment attempt was already reviewed.");markPaidAndActivate(a.tenant,a.subscription,a.invoice,now);
            }else{
                jdbc.update("UPDATE subscription_payment_attempts SET status='REJECTED',verification_note=?,updated_at=? WHERE id=? AND status='PENDING'",request.reason().trim(),now,a.id);
            }
            audit.recordCurrent(request.approved()?"subscription.payment.manual_verified":"subscription.payment.manual_rejected","payment_attempt",a.id.toString(),Map.of("invoiceId",a.invoice.toString(),"reason",request.reason().trim()));
            return jdbc.queryForObject("SELECT id,tenant_id,invoice_id,method,status,amount_minor,currency,manual_reference,provider_order_id,created_at FROM subscription_payment_attempts WHERE id=?",
                    (r,n)->attempt(r),a.id);
        }));
    }

    public void acceptWebhook(String signature,String eventId,byte[] rawBody){
        if(webhookSecret.isBlank())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Payment webhook is not configured.");
        if(rawBody==null||rawBody.length==0||rawBody.length>65536||eventId==null||!eventId.matches("[A-Za-z0-9._:-]{1,128}")||!validSignature(signature,rawBody))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid payment webhook.");
        final JsonNode root;try{root=mapper.readTree(rawBody);}catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid payment webhook.");}
        String type=root.path("event").asText("");if(type.isBlank()||type.length()>100)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid payment webhook.");
        JsonNode payment=root.path("payload").path("payment").path("entity");
        String orderId=payment.path("order_id").asText(null),paymentId=payment.path("id").asText(null),currency=payment.path("currency").asText(null);
        long amount=payment.path("amount").asLong(-1);String providerStatus=payment.path("status").asText("");
        String sanitized=sanitized(type,orderId,paymentId,amount,currency,providerStatus);
        tx.execute(s->inContext(null,null,TenantActorScope.SYSTEM,()->{
            UUID event=UUID.randomUUID();Timestamp now=Timestamp.from(clock.instant());
            int inserted=jdbc.update("INSERT INTO webhook_events(id,provider,provider_event_id,event_type,processing_status,signature_verified,sanitized_payload,received_at) VALUES(?,'RAZORPAY',?,?,'RECEIVED',TRUE,?::jsonb,?) ON CONFLICT(provider,provider_event_id) DO NOTHING",
                    event,eventId,type,sanitized,now);
            if(inserted==0)return null;
            if(!Set.of("payment.captured","payment.failed","payment.authorized").contains(type)||orderId==null||paymentId==null){
                finishEvent(event,"IGNORED",null,now);return null;
            }
            List<WebhookAttempt> attempts=jdbc.query("SELECT id,tenant_id,subscription_id,invoice_id,status,amount_minor,currency,provider_payment_id FROM subscription_payment_attempts WHERE method='RAZORPAY' AND provider_order_id=? FOR UPDATE",
                    (r,n)->new WebhookAttempt(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getObject(3,UUID.class),r.getObject(4,UUID.class),r.getString(5),r.getLong(6),r.getString(7),r.getString(8)),orderId);
            if(attempts.isEmpty()){finishEvent(event,"FAILED","No local attempt matches the provider order.",now);return null;}
            WebhookAttempt a=attempts.getFirst();
            if(!a.currency.equals(currency)||a.amount!=amount){finishEvent(event,"FAILED","Provider amount or currency did not match the invoice.",now);return null;}
            if((type.equals("payment.captured")&&!providerStatus.equals("captured"))
                    ||(type.equals("payment.failed")&&!providerStatus.equals("failed"))
                    ||(type.equals("payment.authorized")&&!providerStatus.equals("authorized"))){
                finishEvent(event,"FAILED","Provider event status did not match its event type.",now);return null;
            }
            if(type.equals("payment.failed")){
                if(a.status.equals("PENDING")||a.status.equals("AUTHORIZED"))jdbc.update("UPDATE subscription_payment_attempts SET status='FAILED',provider_payment_id=?,updated_at=? WHERE id=?",paymentId,now,a.id);
                finishEvent(event,"PROCESSED",null,now);return null;
            }
            if(type.equals("payment.authorized")){
                if(a.status.equals("PENDING"))jdbc.update("UPDATE subscription_payment_attempts SET status='AUTHORIZED',provider_payment_id=?,updated_at=? WHERE id=?",paymentId,now,a.id);
                finishEvent(event,"PROCESSED",null,now);return null;
            }
            if(a.status.equals("VERIFIED")){finishEvent(event,"IGNORED",null,now);return null;}
            if(!a.status.equals("PENDING")&&!a.status.equals("AUTHORIZED")&&!a.status.equals("FAILED")){finishEvent(event,"FAILED","Payment attempt is not in a payable state.",now);return null;}
            jdbc.update("UPDATE subscription_payment_attempts SET status='VERIFIED',provider_payment_id=?,verified_at=?,updated_at=? WHERE id=?",paymentId,now,now,a.id);
            markPaidAndActivate(a.tenant,a.subscription,a.invoice,now);finishEvent(event,"PROCESSED",null,now);return null;
        }));
    }

    private void markPaidAndActivate(UUID tenant,UUID subscription,UUID invoice,Timestamp now){
        int paid=jdbc.update("UPDATE subscription_invoices SET status='PAID',paid_at=? WHERE tenant_id=? AND id=? AND status='OPEN'",now,tenant,invoice);
        if(paid!=1)throw conflict("Invoice is not open or has already been paid.");
        int active=jdbc.update("UPDATE subscriptions SET status='ACTIVE',updated_at=? WHERE tenant_id=? AND id=? AND status='PENDING_PAYMENT'",now,tenant,subscription);
        if(active!=1)throw conflict("Subscription is not awaiting payment.");
        inContext(null,null,TenantActorScope.SYSTEM,()->{notificationEvents.subscriptionActivated(tenant,subscription);return null;});
        // Restore the enclosing admin or webhook scope after writing the platform notification.
        database.applyCurrent();
    }
    private InvoiceData invoiceForPayment(UUID tenant,UUID invoice){
        // Seller RLS intentionally grants no UPDATE policy on invoice/subscription rows, so locking
        // them with FOR UPDATE would make PostgreSQL hide them from this authorized read. The
        // unique pending-attempt index and conditional invoice transition serialize payment state.
        List<InvoiceData> rows=jdbc.query("SELECT i.subscription_id,i.amount_minor,i.currency,i.status,s.status FROM subscription_invoices i JOIN subscriptions s ON s.id=i.subscription_id AND s.tenant_id=i.tenant_id WHERE i.tenant_id=? AND i.id=?",
                (r,n)->new InvoiceData(r.getObject(1,UUID.class),r.getLong(2),r.getString(3),r.getString(4),r.getString(5)),tenant,invoice);
        if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Invoice not found.");InvoiceData d=rows.getFirst();
        if(!d.status.equals("OPEN")||!d.subscriptionStatus.equals("PENDING_PAYMENT"))throw conflict("Invoice is not payable.");return d;
    }
    private void assertNoPendingAttempt(UUID invoice){
        Integer count=jdbc.queryForObject("SELECT count(*) FROM subscription_payment_attempts WHERE invoice_id=? AND status IN ('CREATING','PENDING','AUTHORIZED')",Integer.class,invoice);
        if(count!=null&&count>0)throw conflict("A payment attempt is already pending for this invoice.");
    }
    private InvoiceData invoiceForPaymentAdmin(UUID tenant,UUID invoice){
        List<InvoiceData> rows=jdbc.query("SELECT i.subscription_id,i.amount_minor,i.currency,i.status,s.status FROM subscription_invoices i JOIN subscriptions s ON s.id=i.subscription_id AND s.tenant_id=i.tenant_id WHERE i.tenant_id=? AND i.id=? FOR UPDATE OF i,s",
                (r,n)->new InvoiceData(r.getObject(1,UUID.class),r.getLong(2),r.getString(3),r.getString(4),r.getString(5)),tenant,invoice);
        if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Invoice not found.");InvoiceData d=rows.getFirst();if(!d.status.equals("OPEN")||!d.subscriptionStatus.equals("PENDING_PAYMENT"))throw conflict("Invoice is not payable.");return d;
    }
    private void finishEvent(UUID id,String status,String error,Timestamp now){jdbc.update("UPDATE webhook_events SET processing_status=?,processing_error=?,processed_at=? WHERE id=?",status,error,status.equals("PROCESSED")||status.equals("IGNORED")?now:null,id);}
    private String sanitized(String type,String order,String payment,long amount,String currency,String status){ObjectNode n=mapper.createObjectNode();n.put("event",type);if(order!=null)n.put("order_id",order);if(payment!=null)n.put("payment_id",payment);n.put("amount",amount);if(currency!=null)n.put("currency",currency);n.put("status",status);try{return mapper.writeValueAsString(n);}catch(Exception e){throw new IllegalStateException(e);}}
    private boolean validSignature(String signature,byte[] body){
        if(signature==null||!signature.matches("[a-fA-F0-9]{64}"))return false;
        try{Mac mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8),"HmacSHA256"));byte[] expected=HexFormat.of().parseHex(signature);return MessageDigest.isEqual(mac.doFinal(body),expected);}catch(Exception e){throw new IllegalStateException("Webhook signature verification failed.",e);}
    }
    private static PaymentAttemptView attempt(java.sql.ResultSet r)throws java.sql.SQLException{return new PaymentAttemptView(r.getObject("id",UUID.class),r.getObject("tenant_id",UUID.class),r.getObject("invoice_id",UUID.class),r.getString("method"),r.getString("status"),r.getLong("amount_minor"),r.getString("currency"),r.getString("manual_reference"),r.getString("provider_order_id"),r.getTimestamp("created_at").toInstant());}
    private void requireTenant(String permission,UUID tenant){if(!permissions.hasTenant(SecurityContextHolder.getContext().getAuthentication(),tenant,permission))throw new AccessDeniedException("Tenant subscription permission required.");}
    private void requireAdmin(String permission){if(!permissions.hasAdminPermission(SecurityContextHolder.getContext().getAuthentication(),permission))throw new AccessDeniedException("MFA-protected platform permission required.");}
    private UUID userId(){Authentication a=SecurityContextHolder.getContext().getAuthentication();if(a==null||!(a.getPrincipal() instanceof Jwt jwt))throw new AccessDeniedException("Authenticated user required.");try{return UUID.fromString(jwt.getSubject());}catch(IllegalArgumentException e){throw new AccessDeniedException("Authenticated user required.");}}
    private <T>T inContext(UUID user,UUID tenant,TenantActorScope scope,Supplier<T> action){try(TenantContextHolder.Scope ignored=contexts.install(new TenantExecutionContext(user,tenant,scope))){database.applyCurrent();return action.get();}}
    private static void validateIdempotency(String key){if(key==null||!key.matches("[A-Za-z0-9._:-]{8,128}"))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A valid Idempotency-Key header is required.");}
    private static ResponseStatusException conflict(String message){return new ResponseStatusException(HttpStatus.CONFLICT,message);}
    private record Intent(UUID id,UUID invoice,long amount,String currency,String status,String orderId){}
    private record InvoiceData(UUID subscription,long amount,String currency,String status,String subscriptionStatus){}
    private record LockedAttempt(UUID id,UUID tenant,UUID subscription,UUID invoice,String method,String status,long amount,String currency,String reference){}
    private record WebhookAttempt(UUID id,UUID tenant,UUID subscription,UUID invoice,String status,long amount,String currency,String paymentId){}
}
