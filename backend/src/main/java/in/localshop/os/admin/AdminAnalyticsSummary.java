package in.localshop.os.admin;

import java.time.LocalDate;

public record AdminAnalyticsSummary(
        LocalDate reportingDate,
        long customers,
        long approvedShops,
        long pendingApplications,
        long publishedProducts,
        long ordersToday,
        long orderValueTodayMinor,
        long liveSubscriptions,
        long pendingManualPayments,
        long failedWebhooks) { }
