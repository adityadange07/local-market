package in.localshop.os.notifications;

import java.util.List;

public record NotificationPage(List<NotificationView> items,int offset,int limit,boolean hasMore) { }
