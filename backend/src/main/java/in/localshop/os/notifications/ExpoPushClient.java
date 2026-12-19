package in.localshop.os.notifications;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

@Component
public class ExpoPushClient {
    private static final URI SEND=URI.create("https://exp.host/--/api/v2/push/send");
    private static final URI RECEIPTS=URI.create("https://exp.host/--/api/v2/push/getReceipts");
    private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final ObjectMapper mapper;
    public ExpoPushClient(ObjectMapper mapper){this.mapper=mapper;}

    public List<Ticket> send(List<Message> messages){
        if(messages.isEmpty()||messages.size()>100)throw new IllegalArgumentException("Expo batches contain 1–100 messages.");
        List<Map<String,Object>> body=messages.stream().map(m->Map.<String,Object>of("to",m.token,"title",m.title,"body",m.body,"data",m.data,"sound","default")).toList();
        JsonNode response=post(SEND,body);JsonNode data=response.path("data");
        if(!data.isArray()||data.size()!=messages.size())throw new RetryableDeliveryException("Expo returned an incomplete ticket batch.");
        List<Ticket> result=new ArrayList<>(data.size());
        for(JsonNode ticket:data){
            String status=ticket.path("status").asText("error");String error=ticket.path("details").path("error").asText(null);
            result.add(new Ticket(status.equals("ok"),ticket.path("id").asText(null),error,bounded(ticket.path("message").asText(null))));
        }
        return result;
    }

    public Map<String,Receipt> receipts(List<String> ids){
        if(ids.isEmpty()||ids.size()>300)throw new IllegalArgumentException("Expo receipt batches contain 1–300 IDs.");
        JsonNode response=post(RECEIPTS,Map.of("ids",ids));JsonNode data=response.path("data");
        if(!data.isObject())throw new RetryableDeliveryException("Expo returned an invalid receipt response.");
        Map<String,Receipt> result=new HashMap<>();data.fields().forEachRemaining(e->{JsonNode r=e.getValue();result.put(e.getKey(),new Receipt(r.path("status").asText("error"),r.path("details").path("error").asText(null),bounded(r.path("message").asText(null))));});
        return result;
    }

    private JsonNode post(URI uri,Object body){
        try{
            byte[] bytes=mapper.writeValueAsBytes(body);HttpRequest request=HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(15))
                    .header("Content-Type","application/json").header("Accept","application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(bytes)).build();
            HttpResponse<byte[]> response=client.send(request,HttpResponse.BodyHandlers.ofByteArray());int code=response.statusCode();
            if(code==429||code==408||code>=500)throw new RetryableDeliveryException("Expo push service is temporarily unavailable.");
            if(code<200||code>=300)throw new TerminalDeliveryException("Expo rejected the push request.");
            return mapper.readTree(response.body());
        }catch(RetryableDeliveryException|TerminalDeliveryException e){throw e;}
        catch(InterruptedException e){Thread.currentThread().interrupt();throw new RetryableDeliveryException("Expo push request was interrupted.");}
        catch(Exception e){throw new RetryableDeliveryException("Expo push service is temporarily unavailable.");}
    }
    private static String bounded(String value){return value==null?null:value.substring(0,Math.min(240,value.length()));}
    public record Message(String token,String title,String body,Map<String,Object> data){}
    public record Ticket(boolean accepted,String receiptId,String errorCode,String errorMessage){}
    public record Receipt(String status,String errorCode,String errorMessage){}
    public static class RetryableDeliveryException extends RuntimeException{public RetryableDeliveryException(String m){super(m);}}
    public static class TerminalDeliveryException extends RuntimeException{public TerminalDeliveryException(String m){super(m);}}
}
