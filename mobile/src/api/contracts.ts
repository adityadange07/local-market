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
}
