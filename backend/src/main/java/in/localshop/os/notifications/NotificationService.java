package in.localshop.os.notifications;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.*;
import java.util.function.Supplier;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import com.fasterxml.jackson.databind.ObjectMapper;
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
public class NotificationService {
    private final JdbcTemplate jdbc;private final TenantContextHolder contexts;private final TenantDatabaseContext database;
    private final TransactionTemplate tx;private final PermissionAuthorization permissions;private final Clock clock;
    private final DeviceTokenCipher cipher;private final ObjectMapper mapper;
    public NotificationService(JdbcTemplate jdbc,TenantContextHolder contexts,TenantDatabaseContext database,
            PlatformTransactionManager manager,PermissionAuthorization permissions,Clock clock,DeviceTokenCipher cipher,ObjectMapper mapper){
        this.jdbc=jdbc;this.contexts=contexts;this.database=database;this.tx=new TransactionTemplate(manager);this.permissions=permissions;this.clock=clock;this.cipher=cipher;this.mapper=mapper;
    }
    public NotificationPage customerInbox(int offset,int limit){
        UUID user=userId();checkPage(offset,limit);requireGlobal("customer.notifications.read");
        return tx.execute(s->inContext(user,null,TenantActorScope.CUSTOMER,()->page("recipient_user_id=? AND audience='USER'",user,null,offset,limit)));
    }
    public NotificationPage sellerInbox(UUID tenant,int offset,int limit){
        checkPage(offset,limit);requireTenant("tenant.orders.read",tenant);UUID user=userId();
        return tx.execute(s->inContext(user,tenant,TenantActorScope.SELLER,()->page("tenant_id=? AND audience='TENANT'",tenant,null,offset,limit)));
    }
    public void markCustomerRead(UUID id){
        UUID user=userId();requireGlobal("customer.notifications.read");tx.execute(s->inContext(user,null,TenantActorScope.CUSTOMER,()->{markRead(id);return null;}));
    }
    public void markSellerRead(UUID tenant,UUID id){
        requireTenant("tenant.orders.read",tenant);UUID user=userId();tx.execute(s->inContext(user,tenant,TenantActorScope.SELLER,()->{markRead(id);return null;}));
    }
    public DeviceTokenView registerDevice(DeviceTokenRequest request){
        UUID user=userId();requireGlobal("customer.devices.manage");
        return tx.execute(s->inContext(user,null,TenantActorScope.CUSTOMER,()->{
            String hash=sha256(request.token());byte[] encrypted=cipher.encrypt(request.token());Timestamp now=Timestamp.from(clock.instant());
            return jdbc.queryForObject("INSERT INTO device_tokens(id,user_id,provider,platform,token_hash,encrypted_token,is_active,last_seen_at,created_at,updated_at) " +
                    "VALUES(?,?,'EXPO',?,?,?,TRUE,?,?,?) ON CONFLICT(token_hash) DO UPDATE SET platform=EXCLUDED.platform,encrypted_token=EXCLUDED.encrypted_token,is_active=TRUE,last_seen_at=EXCLUDED.last_seen_at,updated_at=EXCLUDED.updated_at " +
                    "RETURNING id,platform,is_active,last_seen_at",(r,n)->new DeviceTokenView(r.getObject(1,UUID.class),DevicePlatform.valueOf(r.getString(2)),r.getBoolean(3),r.getTimestamp(4).toInstant()),
                    UUID.randomUUID(),user,request.platform().name(),hash,encrypted,now,now,now);
        }));
    }
    public void revokeDevice(UUID id){
        UUID user=userId();requireGlobal("customer.devices.manage");tx.execute(s->inContext(user,null,TenantActorScope.CUSTOMER,()->{
            int changed=jdbc.update("UPDATE device_tokens SET is_active=FALSE,updated_at=? WHERE id=? AND user_id=? AND is_active",Timestamp.from(clock.instant()),id,user);
            if(changed==0){Integer visible=jdbc.queryForObject("SELECT count(*) FROM device_tokens WHERE id=? AND user_id=?",Integer.class,id,user);if(visible==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Device token not found.");}
            return null;
        }));
    }
    private NotificationPage page(String predicate,Object first,Object second,int offset,int limit){
        String sql="SELECT id,event_code,title,message,payload::text,created_at,read_at FROM notifications WHERE "+predicate+" ORDER BY created_at DESC,id DESC OFFSET ? LIMIT ?";
        List<NotificationView> rows=second==null?jdbc.query(sql,(r,n)->view(r),first,offset,limit+1):jdbc.query(sql,(r,n)->view(r),first,second,offset,limit+1);
        boolean more=rows.size()>limit;return new NotificationPage(more?rows.subList(0,limit):rows,offset,limit,more);
    }
    private NotificationView view(java.sql.ResultSet r)throws java.sql.SQLException{try{return new NotificationView(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getString(4),mapper.readTree(r.getString(5)),r.getTimestamp(6).toInstant(),r.getTimestamp(7)==null?null:r.getTimestamp(7).toInstant());}catch(Exception e){throw new java.sql.SQLException("Invalid notification payload.",e);}}
    private void markRead(UUID id){Timestamp now=Timestamp.from(clock.instant());int changed=jdbc.update("UPDATE notifications SET read_at=? WHERE id=? AND read_at IS NULL",now,id);if(changed==0){Integer visible=jdbc.queryForObject("SELECT count(*) FROM notifications WHERE id=?",Integer.class,id);if(visible==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Notification not found.");}}
    private void requireTenant(String permission,UUID tenant){if(!permissions.hasTenant(SecurityContextHolder.getContext().getAuthentication(),tenant,permission))throw new AccessDeniedException("Tenant notification permission required.");}
    private void requireGlobal(String permission){if(!permissions.hasGlobal(SecurityContextHolder.getContext().getAuthentication(),permission))throw new AccessDeniedException("Notification permission required.");}
    private UUID userId(){Authentication a=SecurityContextHolder.getContext().getAuthentication();if(a==null||!(a.getPrincipal() instanceof Jwt jwt))throw new AccessDeniedException("Authenticated user required.");try{return UUID.fromString(jwt.getSubject());}catch(IllegalArgumentException e){throw new AccessDeniedException("Authenticated user required.");}}
    private <T>T inContext(UUID user,UUID tenant,TenantActorScope scope,Supplier<T> action){try(TenantContextHolder.Scope ignored=contexts.install(new TenantExecutionContext(user,tenant,scope))){database.applyCurrent();return action.get();}}
    private static void checkPage(int offset,int limit){if(offset<0||offset>10000||limit<1||limit>100)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"offset must be 0–10000 and limit must be 1–100.");}
    private static String sha256(String token){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));}catch(Exception e){throw new IllegalStateException(e);}}
}
