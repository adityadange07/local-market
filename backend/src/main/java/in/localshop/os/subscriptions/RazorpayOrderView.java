package in.localshop.os.subscriptions;

import java.util.UUID;

public record RazorpayOrderView(UUID attemptId,String gatewayOrderId,String keyId,long amountMinor,String currency) { }
