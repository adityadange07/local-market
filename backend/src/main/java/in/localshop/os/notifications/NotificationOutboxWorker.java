package in.localshop.os.notifications;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.*;
import java.util.function.Supplier;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.localshop.os.tenancy.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** At-least-once Expo sender; clients can deduplicate using notificationId in the data payload. */
@Component
public class NotificationOutboxWorker {
    private static final Logger log=LoggerFactory.getLogger(NotificationOutboxWorker.class);
    private static final int MAX_ATTEMPTS=20;
    private final JdbcTemplate jdbc;private final TenantContextHolder contexts;private final TenantDatabaseContext database;
    private final TransactionTemplate tx;private final Clock clock;private final DeviceTokenCipher cipher;
    private final ExpoPushClient expo;private final ObjectMapper mapper;
    public NotificationOutboxWorker(JdbcTemplate jdbc,TenantContextHolder contexts,TenantDatabaseContext database,
            PlatformTransactionManager manager,Clock clock,DeviceTokenCipher cipher,ExpoPushClient expo,ObjectMapper mapper){
        this.jdbc=jdbc;this.contexts=contexts;this.database=database;this.tx=new TransactionTemplate(manager);
        this.clock=clock;this.cipher=cipher;this.expo=expo;this.mapper=mapper;
    }

    @Scheduled(fixedDelayString="${localshop.notifications.dispatch-interval-ms:10000}",initialDelayString="${localshop.notifications.dispatch-initial-delay-ms:5000}")
    public void dispatchDue(){
        for(int i=0;i<10;i++){
            Claim claim;
            try{claim=claimNext();}catch(RuntimeException e){log.warn("Notification outbox claim failed.");return;}
            if(claim==null)return;
            try{dispatch(claim);}
            catch(ExpoPushClient.TerminalDeliveryException e){fail(claim,true,"provider_rejected");}
            catch(RuntimeException e){fail(claim,false,"provider_unavailable");log.warn("Notification delivery will retry. outboxId={}",claim.id);}
        }
    }

    @Scheduled(fixedDelayString="${localshop.notifications.receipt-interval-ms:600000}",initialDelayString="${localshop.notifications.receipt-initial-delay-ms:900000}")
    public void reconcileReceipts(){
        List<ReceiptTarget> pending;
        try{pending=system(()->{
            Timestamp now=Timestamp.from(clock.instant());
            jdbc.update("UPDATE notification_push_receipts SET status='ERROR',error_code='ReceiptExpired',error_message='Provider receipt expired',checked_at=? WHERE status='PENDING' AND created_at<?",now,Timestamp.from(clock.instant().minus(Duration.ofDays(7))));
            return jdbc.query("SELECT id,provider_ticket_id,token_hash FROM notification_push_receipts " +
                    "WHERE status='PENDING' AND created_at<=? AND provider_ticket_id IS NOT NULL ORDER BY created_at,id LIMIT 300",
                    (r,n)->new ReceiptTarget(r.getObject(1,UUID.class),r.getString(2),r.getString(3)),Timestamp.from(clock.instant().minus(Duration.ofMinutes(15))));
        });}
        catch(RuntimeException e){log.warn("Notification receipt lookup failed.");return;}
        for(int start=0;start<pending.size();start+=300){
            List<ReceiptTarget> batch=pending.subList(start,Math.min(start+300,pending.size()));
            try{
                Map<String,ExpoPushClient.Receipt> results=expo.receipts(batch.stream().map(ReceiptTarget::ticket).toList());
                system(()->{for(ReceiptTarget target:batch){ExpoPushClient.Receipt result=results.get(target.ticket);if(result==null)continue;
                    Timestamp now=Timestamp.from(clock.instant());boolean ok=result.status().equals("ok");
                    jdbc.update("UPDATE notification_push_receipts SET status=?,error_code=?,error_message=?,checked_at=? WHERE id=? AND status='PENDING'",
                            ok?"OK":"ERROR",ok?null:safeCode(result.errorCode()),ok?null:"Expo delivery receipt error",now,target.id);
                    if("DeviceNotRegistered".equals(result.errorCode()))deactivate(target.tokenHash,now);
                }return null;});
            }catch(RuntimeException e){log.warn("Expo receipt reconciliation will retry.");}
        }
    }

    private void dispatch(Claim claim){
        List<Device> devices=recipients(claim);
        if(devices.isEmpty()){complete(claim,"SKIPPED");return;}
        if(devices.size()>5000)throw new ExpoPushClient.TerminalDeliveryException("Tenant has too many active notification devices.");
        List<ExpoPushClient.Message> messages=new ArrayList<>(devices.size());
        Map<String,String> hashByToken=new HashMap<>();
        Map<String,Object> data=new LinkedHashMap<>();data.put("notificationId",claim.notificationId.toString());data.put("eventCode",claim.eventCode);data.put("payload",claim.payload);
        for(Device device:devices){String token=cipher.decrypt(device.encrypted);messages.add(new ExpoPushClient.Message(token,claim.title,claim.message,data));hashByToken.put(token,device.hash);}
        for(int start=0;start<messages.size();start+=100){
            extendLease(claim.id);
            List<ExpoPushClient.Message> chunk=messages.subList(start,Math.min(start+100,messages.size()));
            List<ExpoPushClient.Ticket> tickets=expo.send(chunk);
            if(tickets.size()!=chunk.size())throw new ExpoPushClient.RetryableDeliveryException("Expo ticket count mismatch.");
            List<ReceiptWrite> writes=new ArrayList<>(tickets.size());
            for(int i=0;i<tickets.size();i++){ExpoPushClient.Ticket ticket=tickets.get(i);String token=chunk.get(i).token();
                if(ticket.accepted()&&(ticket.receiptId()==null||!ticket.receiptId().matches("[A-Za-z0-9_-]{8,128}")))
                    throw new ExpoPushClient.RetryableDeliveryException("Expo returned an invalid receipt ticket.");
                writes.add(new ReceiptWrite(hashByToken.get(token),ticket));}
            if(saveTickets(claim,writes))throw new ExpoPushClient.RetryableDeliveryException("Expo rate-limited one or more devices.");
        }
        complete(claim,"SENT");
    }

    private Claim claimNext(){
        return system(()->{
            Timestamp now=Timestamp.from(clock.instant());
            jdbc.update("UPDATE notification_outbox SET status='DEAD',lease_until=NULL,last_error='attempt_limit',updated_at=? " +
                    "WHERE attempt_count>=? AND ((status IN ('PENDING','RETRY') AND next_attempt_at<=?) OR (status='IN_FLIGHT' AND lease_until<=?))",
                    now,MAX_ATTEMPTS,now,now);
            List<UUID> ids=jdbc.query("SELECT id FROM notification_outbox WHERE attempt_count<? AND " +
                    "((status IN ('PENDING','RETRY') AND next_attempt_at<=?) OR (status='IN_FLIGHT' AND lease_until<=?)) " +
                    "ORDER BY next_attempt_at,created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED",
                    (r,n)->r.getObject(1,UUID.class),MAX_ATTEMPTS,now,now);
            if(ids.isEmpty())return null;UUID id=ids.getFirst();
            int updated=jdbc.update("UPDATE notification_outbox SET status='IN_FLIGHT',attempt_count=attempt_count+1,lease_until=?,last_error=NULL,updated_at=? WHERE id=?",
                    Timestamp.from(clock.instant().plus(Duration.ofMinutes(2))),now,id);
            if(updated!=1)return null;
            return jdbc.queryForObject("SELECT o.id,o.notification_id,o.tenant_id,o.audience,o.recipient_user_id,o.attempt_count,n.event_code,n.title,n.message,n.payload::text " +
                    "FROM notification_outbox o JOIN notifications n ON n.id=o.notification_id WHERE o.id=?",
                    (r,n)->new Claim(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getObject(3,UUID.class),r.getString(4),r.getObject(5,UUID.class),r.getInt(6),r.getString(7),r.getString(8),r.getString(9),readJson(r.getString(10))),id);
        });
    }

    private List<Device> recipients(Claim c){
        return system(()->{
            String scope=c.audience.equals("USER")?"d.user_id=?":"EXISTS (SELECT 1 FROM tenant_members tm WHERE tm.user_id=d.user_id AND tm.tenant_id=? AND tm.status='ACTIVE')";
            Object target=c.audience.equals("USER")?c.recipient:c.tenant;
            return jdbc.query("SELECT d.token_hash,d.encrypted_token FROM device_tokens d JOIN users u ON u.id=d.user_id " +
                    "WHERE d.is_active AND u.status='ACTIVE' AND "+scope+" ORDER BY d.id LIMIT 5001",
                    (r,n)->new Device(r.getString(1),r.getBytes(2)),target);
        });
    }

    private boolean saveTickets(Claim claim,List<ReceiptWrite> writes){
        return system(()->{Timestamp now=Timestamp.from(clock.instant());boolean retry=false;for(ReceiptWrite write:writes){ExpoPushClient.Ticket ticket=write.ticket;
            if(!ticket.accepted()&&"DeviceNotRegistered".equals(ticket.errorCode()))deactivate(write.hash,now);
            if(!ticket.accepted()&&"MessageRateExceeded".equals(ticket.errorCode()))retry=true;
            jdbc.update("INSERT INTO notification_push_receipts(id,outbox_id,token_hash,provider_ticket_id,status,error_code,error_message,created_at,checked_at) " +
                    "VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(provider_ticket_id) WHERE provider_ticket_id IS NOT NULL DO NOTHING",
                    UUID.randomUUID(),claim.id,write.hash,ticket.accepted()?ticket.receiptId():null,ticket.accepted()?"PENDING":"ERROR",
                    ticket.accepted()?null:safeCode(ticket.errorCode()),ticket.accepted()?null:"Expo push ticket rejected",now,ticket.accepted()?null:now);
        }return retry;});
    }

    private void complete(Claim c,String status){system(()->{Timestamp now=Timestamp.from(clock.instant());jdbc.update(
            "UPDATE notification_outbox SET status=?,sent_at=?,lease_until=NULL,updated_at=? WHERE id=? AND status='IN_FLIGHT'",
            status,now,now,c.id);return null;});}
    private void extendLease(UUID id){system(()->{Timestamp now=Timestamp.from(clock.instant());jdbc.update(
            "UPDATE notification_outbox SET lease_until=?,updated_at=? WHERE id=? AND status='IN_FLIGHT'",
            Timestamp.from(clock.instant().plus(Duration.ofMinutes(2))),now,id);return null;});}
    private void fail(Claim c,boolean terminal,String code){system(()->{
        Timestamp now=Timestamp.from(clock.instant());boolean dead=terminal||c.attempt>=MAX_ATTEMPTS;
        long base=Math.min(21600L,30L<<Math.min(10,Math.max(0,c.attempt-1)));long delay=base+java.util.concurrent.ThreadLocalRandom.current().nextLong(Math.max(1,base/4));
        jdbc.update("UPDATE notification_outbox SET status=?,lease_until=NULL,next_attempt_at=?,last_error=?,updated_at=? WHERE id=? AND status='IN_FLIGHT'",
                dead?"DEAD":"RETRY",Timestamp.from(clock.instant().plusSeconds(delay)),code,now,c.id);return null;
    });}
    private void deactivate(String hash,Timestamp now){jdbc.update("UPDATE device_tokens SET is_active=FALSE,updated_at=? WHERE token_hash=? AND is_active",now,hash);}
    private JsonNode readJson(String json){try{return mapper.readTree(json);}catch(Exception e){throw new IllegalStateException("Invalid queued notification payload.",e);}}
    private <T>T system(Supplier<T> work){return tx.execute(s->{try(TenantContextHolder.Scope ignored=contexts.install(new TenantExecutionContext(null,null,TenantActorScope.SYSTEM))){database.applyCurrent();return work.get();}});}
    private static String safeCode(String code){return code==null?"provider_error":code.replaceAll("[^A-Za-z0-9_.-]","_").substring(0,Math.min(64,code.length()));}
    private record Claim(UUID id,UUID notificationId,UUID tenant,String audience,UUID recipient,int attempt,String eventCode,String title,String message,JsonNode payload){}
    private record Device(String hash,byte[] encrypted){}
    private record ReceiptTarget(UUID id,String ticket,String tokenHash){}
    private record ReceiptWrite(String hash,ExpoPushClient.Ticket ticket){}
}
