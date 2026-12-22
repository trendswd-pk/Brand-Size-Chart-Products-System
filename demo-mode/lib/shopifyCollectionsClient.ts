import {
  fetchShopifyCollectionOptions,
  type ShopifyCollectionOption,
} from '@/lib/shopifyCollections'
import { requireDemoShopifyStore } from '@/lib/connectedShopifyStoresClient'

export type { ShopifyCollectionOption }

/** Demo Mode: load mock collections without hitting an API route. */
export async function fetchShopifyCollectionsForProductForm(storeId: string): Promise<ShopifyCollectionOption[]> {
  requireDemoShopifyStore(storeId)
  return fetchShopifyCollectionOptions()
}
