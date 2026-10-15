import {
  fetchShopifyProductOptions,
  type ShopifyProductOption,
} from '@/lib/shopifyProducts'

export type { ShopifyProductOption }

/** Demo Mode: load mock products without hitting an API route. */
export async function fetchShopifyProductsForSizeChartUpdate(
  search = ''
): Promise<ShopifyProductOption[]> {
  return fetchShopifyProductOptions(search)
}
