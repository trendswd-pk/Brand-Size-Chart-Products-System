import {
  fetchShopifyProductOptions,
  fetchShopifyProductsWithCollections,
  type ShopifyProductOption,
  type ShopifyProductWithCollections,
} from '@/lib/shopifyProducts'

export type { ShopifyProductOption, ShopifyProductWithCollections }

/** Demo Mode: load mock products without hitting an API route. */
export async function fetchShopifyProductsForSizeChartUpdate(
  search = ''
): Promise<ShopifyProductOption[]> {
  return fetchShopifyProductOptions(search)
}

/** Demo Mode: search products that already have collections. */
export async function searchShopifyProductsWithCollections(
  search: string
): Promise<ShopifyProductWithCollections[]> {
  return fetchShopifyProductsWithCollections(search)
}
