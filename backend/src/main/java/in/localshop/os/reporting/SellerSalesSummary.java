package in.localshop.os.reporting;

import java.time.LocalDate;
import java.util.List;

public record SellerSalesSummary(LocalDate fromDate, LocalDate toDate, long completedOrders,
        long grossSalesMinor, long averageOrderValueMinor, List<DailySales> dailySales,
        List<TopProduct> topProducts) {
    public record DailySales(LocalDate date, long completedOrders, long grossSalesMinor) { }
    public record TopProduct(String productName, long unitsSold, long grossSalesMinor) { }
}
