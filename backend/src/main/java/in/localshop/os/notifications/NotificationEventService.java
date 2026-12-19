package in.localshop.os.notifications;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.Map;
import java.util.Locale;
import java.util.UUID;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Writes in-app notices and the push-delivery outbox in the business transaction. */
@Service
public class NotificationEventService {
    private final JdbcTemplate jdbc;private final ObjectMapper mapper;private final Clock clock;
    public NotificationEventService(JdbcTemplate jdbc,ObjectMapper mapper,Clock clock){this.jdbc=jdbc;this.mapper=mapper;this.clock=clock;}

    public void orderPlaced(UUID tenant,UUID order){
        emit(tenant,null,order,"ORDER_PLACED","New order received","A customer placed an order.","order-placed:"+order,Map.of("orderId",order.toString()));
    }
    public void orderStatusChanged(UUID tenant,UUID order,UUID customer,String status,long version){
        emit(tenant,customer,order,"ORDER_STATUS_CHANGED","Order update","Your order status is now "+status.toLowerCase(Locale.ROOT).replace('_',' ')+".",
                "order-status:"+order+":"+version,Map.of("orderId",order.toString(),"status",status));
    }
    public void subscriptionActivated(UUID tenant,UUID subscription){
        emit(tenant,null,null,"SUBSCRIPTION_ACTIVATED","Subscription active","Your shop subscription is active.",
                "subscription-active:"+subscription,Map.of("subscriptionId",subscription.toString()));
    }
    private void emit(UUID tenant,UUID user,UUID order,String event,String title,String message,String dedupe,Map<String,String> payload){
        try{
            UUID id=UUID.randomUUID();Timestamp now=Timestamp.from(clock.instant());String audience=user==null?"TENANT":"USER";
            String json=mapper.writeValueAsString(payload);
            int inserted=jdbc.update("INSERT INTO notifications(id,tenant_id,audience,recipient_user_id,order_id,event_code,dedupe_key,title,message,payload,created_at) " +
                    "VALUES(?,?,?,?,?,?,?,?,?,?::jsonb,?) ON CONFLICT(dedupe_key) DO NOTHING",id,tenant,audience,user,order,event,dedupe,title,message,json,now);
            if(inserted==1)jdbc.update("INSERT INTO notification_outbox(id,notification_id,tenant_id,order_id,audience,recipient_user_id,event_code,created_at,updated_at) " +
                    "VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(notification_id,audience,recipient_user_id) DO NOTHING",UUID.randomUUID(),id,tenant,order,audience,user,event,now,now);
        }catch(com.fasterxml.jackson.core.JsonProcessingException e){throw new IllegalStateException("Notification payload serialization failed.",e);}
    }
}
