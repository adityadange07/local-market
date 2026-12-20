export type OtpPurpose = 'CUSTOMER_LOGIN' | 'SELLER_LOGIN' | 'SELLER_REGISTRATION' | 'ADMIN_LOGIN';

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshExpiresAt: string;
}

export interface OtpRequestResponse {
  challengeId: string;
  message: string;
}

export interface OtpVerifyResponse {
  verified: boolean;
  nextAction: string;
  tokens: TokenResponse;
  message: string;
}

export interface ShopApplication {
  tenantId: string;
  accountName: string;
  storeName: string;
  slug: string;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
}

export interface ShopApplicationList {
  items: ShopApplication[];
}

export type OrderStatus =
  | 'PENDING_SELLER_ACCEPTANCE'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY'
  | 'OUT_FOR_DELIVERY'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export interface OrderView {
  id: string;
  status: OrderStatus;
  shopSlug: string;
  shopName: string;
  fulfillmentMethod: 'DELIVERY' | 'PICKUP';
  paymentMethod: 'UPI_DIRECT' | 'COD';
  paymentStatus: string;
  subtotalMinor: number;
  sellerUpiVpa: string | null;
  sellerPayeeName: string | null;
  deliveryAddress: string | null;
  items: Array<{
    variantId: string;
    productName: string;
    variantName: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
  }>;
  createdAt: string;
}

export interface OrderDetail {
  order: OrderView;
  version: number;
  history: Array<{ status: OrderStatus; note: string | null; createdAt: string }>;
}

export interface OrderPage {
  items: OrderDetail[];
  offset: number;
  limit: number;
  hasMore: boolean;
}

export interface SellerNotification {
  id: string;
  eventCode: string;
  title: string;
  message: string;
  payload: Record<string, unknown>;
  createdAt: string;
  readAt: string | null;
}

export interface SellerNotificationPage {
  items: SellerNotification[];
  offset: number;
  limit: number;
  hasMore: boolean;
}

export interface ShopReview {
  id: string;
  orderId: string;
  shopName: string;
  rating: number;
  body: string | null;
  createdAt: string;
}

export interface ShopReviewPage {
  items: ShopReview[];
  offset: number;
  limit: number;
  hasMore: boolean;
  averageRating: number;
  totalReviews: number;
}

export interface TeamMember {
  userId: string;
  phone: string;
  roleCode: 'TENANT_OWNER' | 'TENANT_MANAGER' | 'TENANT_STAFF';
  status: 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
  joinedAt: string | null;
}

export interface SellerSalesSummary {
  fromDate: string;
  toDate: string;
  completedOrders: number;
  grossSalesMinor: number;
  averageOrderValueMinor: number;
  dailySales: Array<{ date: string; completedOrders: number; grossSalesMinor: number }>;
  topProducts: Array<{ productName: string; unitsSold: number; grossSalesMinor: number }>;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  version: number;
  name: string;
  description: string | null;
  billingInterval: 'MONTHLY' | 'ANNUAL';
  priceMinor: number;
  currency: string;
  graceDays: number;
  active: boolean;
}

export interface SubscriptionPlanRequest {
  code: string;
  name: string;
  description: string;
  billingInterval: 'MONTHLY' | 'ANNUAL';
  priceMinor: number;
  graceDays: number;
}

export interface Subscription {
  id: string;
  tenantId: string;
  planId: string;
  planName: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  gracePeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface SubscriptionInvoice {
  id: string;
  invoiceNumber: string;
  planName: string;
  billingInterval: 'MONTHLY' | 'ANNUAL';
  periodStart: string;
  periodEnd: string;
  amountMinor: number;
  currency: string;
  status: 'OPEN' | 'PAID' | 'VOID';
  issuedAt: string;
  dueAt: string;
  paidAt: string | null;
}

export interface PaymentAttempt {
  id: string;
  tenantId: string;
  invoiceId: string;
  method: string;
  status: string;
  amountMinor: number;
  currency: string;
  reference: string | null;
  providerOrderId: string | null;
  createdAt: string;
}

export interface WebhookEvent {
  id: string;
  providerEventId: string;
  eventType: string;
  processingStatus: string;
  processingError: string | null;
  receivedAt: string;
  processedAt: string | null;
}

export interface AuditEvent {
  id: string;
  actorUserId: string;
  tenantId: string | null;
  actorScope: string;
  actionCode: string;
  objectType: string;
  objectId: string;
  correlationId: string | null;
  changeSummary: string;
  createdAt: string;
}

export interface AdminCustomer {
  id: string;
  maskedPhone: string;
  status: string;
  createdAt: string;
}

export interface AdminAnalyticsSummary {
  reportingDate: string;
  customers: number;
  approvedShops: number;
  pendingApplications: number;
  publishedProducts: number;
  ordersToday: number;
  orderValueTodayMinor: number;
  liveSubscriptions: number;
  pendingManualPayments: number;
  failedWebhooks: number;
}

export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface CustomerSupportTicket {
  id: string;
  orderId: string | null;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSupportTicket extends CustomerSupportTicket {
  customerId: string;
  maskedPhone: string;
  tenantId: string | null;
}

export interface Product {
  id: string;
  categoryId: string;
  categoryName: string;
  sku: string | null;
  slug: string;
  name: string;
  description: string | null;
  priceMinor: number;
  compareAtPriceMinor: number | null;
  currency: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  updatedAt: string;
  primaryImageId: string | null;
}

export interface Category {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
}

export interface AdminCategory extends Category {
  active: boolean;
}

export interface AdminCategoryRequest {
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
}

export interface ProductVariant {
  id: string;
  productId: string;
  variantCode: string;
  name: string;
  sku: string | null;
  priceMinor: number | null;
  active: boolean;
  updatedAt: string;
}

export interface Inventory {
  variantId: string;
  quantityOnHand: number;
  reservedQuantity: number;
  availableQuantity: number;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  variantId: string;
  type: string;
  quantityDelta: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  createdAt: string;
}

export interface ProductImage {
  id: string;
  productId: string;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  byteSize: number;
  sha256: string;
  scanStatus: string;
  sortOrder: number;
  createdAt: string;
}

export interface StoreAddress {
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  locality: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: number;
  longitude: number;
}

export interface StoreHour {
  dayOfWeek: number;
  opensAt: string | null;
  closesAt: string | null;
  closed: boolean;
}

export interface StoreFulfillment {
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  deliveryRadiusMeters: number | null;
  minimumOrderMinor: number;
  timezone: string;
}

export interface SellerStore {
  storeId: string;
  displayName: string;
  description: string | null;
  slug: string;
  status: string;
  address: StoreAddress | null;
  fulfillment: StoreFulfillment | null;
  hours: StoreHour[];
}

export interface StorePaymentSettings {
  upiVpa: string | null;
  payeeName: string | null;
  updatedAt: string | null;
}

export interface MarketplacePage<T> {
  items: T[];
  offset: number;
  limit: number;
  total: number;
}

export interface NearbyShop {
  storeId: string;
  slug: string;
  name: string;
  description: string | null;
  locality: string;
  city: string;
  postalCode: string;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  distanceMeters: number;
}

export interface ShopSearchResult {
  storeId: string;
  slug: string;
  name: string;
  description: string | null;
  locality: string;
  city: string;
  postalCode: string;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
}

export interface ProductSearchResult {
  productId: string;
  productSlug: string;
  productName: string;
  categorySlug: string;
  categoryName: string;
  priceMinor: number;
  shopSlug: string;
  shopName: string;
  city: string;
}

export interface PublicStorefront {
  displayName: string;
  description: string | null;
  slug: string;
  address: StoreAddress | null;
  fulfillment: StoreFulfillment | null;
  hours: StoreHour[];
}

export interface PublicProductVariant {
  id: string;
  variantCode: string;
  name: string;
  priceMinor: number | null;
}

export interface CustomerAddress {
  id: string;
  label: string;
  recipientName: string;
  recipientPhone: string | null;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  locality: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
  defaultAddress: boolean;
  updatedAt: string;
}

export interface CartItem {
  id: string;
  variantId: string;
  productSlug: string;
  productName: string;
  variantCode: string;
  variantName: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}

export interface CustomerCart {
  id: string | null;
  shopSlug: string | null;
  shopName: string | null;
  items: CartItem[];
  subtotalMinor: number;
}

export interface CustomerOrderPage {
  items: Array<{ order: OrderView; version: number; history: Array<{ status: string; note: string | null; createdAt: string }> }>;
  offset: number;
  limit: number;
  hasMore: boolean;
}

export interface ApiProblem {
  code?: string;
  message?: string;
  traceId?: string;
}
