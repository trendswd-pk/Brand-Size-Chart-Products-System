import {
  fetchShopifyCollectionOptions,
  type ShopifyCollectionOption,
} from '@/lib/shopifyCollections'

export type { ShopifyCollectionOption }

/** Demo Mode: load mock collections without hitting an API route. */
export async function fetchShopifyCollectionsForProductForm(): Promise<ShopifyCollectionOption[]> {
  return fetchShopifyCollectionOptions()
}
