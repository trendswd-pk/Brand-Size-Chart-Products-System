import {
  fetchShopifyProductOptions,
  fetchShopifyProductsWithCollections,
  type ShopifyProductOption,
  type ShopifyProductWithCollections,
} from '@/lib/shopifyProducts'
import { requireDemoShopifyStore } from '@/lib/connectedShopifyStoresClient'

export type { ShopifyProductOption, ShopifyProductWithCollections }

/** Demo Mode: load mock products without hitting an API route. */
export async function fetchShopifyProductsForSizeChartUpdate(
  search = '',
  storeId: string
): Promise<ShopifyProductOption[]> {
  requireDemoShopifyStore(storeId)
  return fetchShopifyProductOptions(search)
}

/** Demo Mode: search products that already have collections. */
export async function searchShopifyProductsWithCollections(
  search: string,
  storeId: string
): Promise<ShopifyProductWithCollections[]> {
  requireDemoShopifyStore(storeId)
  return fetchShopifyProductsWithCollections(search)
}
