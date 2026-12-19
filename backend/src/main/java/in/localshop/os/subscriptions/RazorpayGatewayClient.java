package in.localshop.os.subscriptions;

import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class RazorpayGatewayClient {
    private static final URI ORDERS_URI=URI.create("https://api.razorpay.com/v1/orders");
    private final ObjectMapper mapper; private final HttpClient client; private final String keyId,keySecret;
    public RazorpayGatewayClient(ObjectMapper mapper,@Value("${localshop.billing.razorpay.key-id:}") String keyId,
            @Value("${localshop.billing.razorpay.key-secret:}") String keySecret){
        this.mapper=mapper;this.keyId=keyId;this.keySecret=keySecret;
        this.client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    }
    public GatewayOrder createOrder(long amountMinor,String currency,String receipt,String invoiceId){
        if(keyId.isBlank()||keySecret.isBlank())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Online subscription payments are not configured.");
        try{
            byte[] body=mapper.writeValueAsBytes(Map.of("amount",amountMinor,"currency",currency,"receipt",receipt,
                    "notes",Map.of("invoice_id",invoiceId)));
            String auth=Base64.getEncoder().encodeToString((keyId+":"+keySecret).getBytes(StandardCharsets.UTF_8));
            HttpRequest request=HttpRequest.newBuilder(ORDERS_URI).timeout(Duration.ofSeconds(10))
                    .header("Authorization","Basic "+auth).header("Content-Type","application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body)).build();
            HttpResponse<byte[]> response=client.send(request,HttpResponse.BodyHandlers.ofByteArray());
            if(response.statusCode()<200||response.statusCode()>=300)throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Payment provider did not create an order.");
            JsonNode json=mapper.readTree(response.body());String id=json.path("id").asText();
            if(!id.matches("order_[A-Za-z0-9]{4,64}")||json.path("amount").asLong(-1)!=amountMinor||!currency.equals(json.path("currency").asText()))
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Payment provider returned an invalid order.");
            return new GatewayOrder(id);
        }catch(ResponseStatusException e){throw e;}
        catch(InterruptedException e){Thread.currentThread().interrupt();throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Payment provider request was interrupted.");}
        catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Payment provider is temporarily unavailable.");}
    }
    public String keyId(){return keyId;}
    public record GatewayOrder(String id){}
}
