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
