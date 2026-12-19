package in.localshop.os.orders;
import java.util.UUID;
public record OrderItemView(UUID variantId, String productName, String variantName,
        int quantity, long unitPriceMinor, long lineTotalMinor) { }
