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

export interface Storefront {
  displayName: string;
  description: string | null;
  slug: string;
  address: { locality: string; city: string; addressLine1: string; addressLine2: string | null; postalCode: string } | null;
  fulfillment: { deliveryEnabled: boolean; pickupEnabled: boolean; minimumOrderMinor: number } | null;
  hours: Array<{ dayOfWeek: number; opensAt: string | null; closesAt: string | null; closed: boolean }>;
}

export interface PublicProduct {
  id: string;
  categoryId: string;
  categoryName: string;
  sku: string;
  slug: string;
  name: string;
  description: string | null;
  priceMinor: number;
  compareAtPriceMinor: number | null;
  currency: string;
  status: string;
  updatedAt: string;
  primaryImageId: string | null;
}

export interface PublicVariant { id: string; variantCode: string; name: string; priceMinor: number | null; }
export interface CartItem { id: string; variantId: string; productSlug: string; productName: string; variantCode: string; variantName: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number; }
export interface CustomerCart { id: string | null; shopSlug: string | null; shopName: string | null; items: CartItem[]; subtotalMinor: number; }
export interface CustomerAddress { id: string; label: string; recipientName: string; recipientPhone: string | null; addressLine1: string; addressLine2: string | null; landmark: string | null; locality: string; city: string; state: string; postalCode: string; latitude: number | null; longitude: number | null; defaultAddress: boolean; updatedAt: string; }
export interface CustomerAddressInput { label: string; recipientName: string; recipientPhone: string | null; addressLine1: string; addressLine2: string | null; landmark: string | null; locality: string; city: string; state: string; postalCode: string; latitude: number | null; longitude: number | null; defaultAddress: boolean; }
export interface CustomerOrder { id: string; status: string; shopSlug: string; shopName: string; fulfillmentMethod: 'DELIVERY' | 'PICKUP'; paymentMethod: 'UPI_DIRECT' | 'COD'; paymentStatus: string; subtotalMinor: number; sellerUpiVpa: string | null; sellerPayeeName: string | null; deliveryAddress: string | null; items: Array<{ variantId: string; productName: string; variantName: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number }>; createdAt: string; }
export interface CustomerOrderDetail { order: CustomerOrder; version: number; history: Array<{ status: string; note: string | null; createdAt: string }>; }
export interface CustomerOrderPage { items: CustomerOrderDetail[]; offset: number; limit: number; hasMore: boolean; }
export interface CustomerNotification { id: string; eventCode: string; title: string; message: string; payload: Record<string, unknown>; createdAt: string; readAt: string | null; }
export interface CustomerNotificationPage { items: CustomerNotification[]; offset: number; limit: number; hasMore: boolean; }
export interface ShopReview { id: string; orderId: string; shopName: string; rating: number; body: string | null; createdAt: string; }
export interface ShopReviewPage { items: ShopReview[]; offset: number; limit: number; hasMore: boolean; averageRating: number; totalReviews: number; }
export interface CustomerReview { id: string; orderId: string; shopName: string | null; rating: number; body: string | null; createdAt: string; }
export interface CustomerProfile { userId: string; displayName: string; email: string | null; phoneE164: string; }
export interface CustomerProfileInput { displayName: string; email: string | null; }
export interface CustomerSupportTicket { id: string; orderId: string | null; subject: string; message: string; status: string; resolutionNote: string | null; createdAt: string; updatedAt: string; }
