import type { ProductDetail } from '@/lib/productDetails'

export type ShopifyProductCreateResult = {
  productId: string
  handle: string
  title: string
  adminUrl: string
  sizeChartMetafield?: 'set' | 'skipped' | 'failed'
  sizeChartImageUrl?: string | null
  sizeChartWarning?: string
  collectionsJoined?: string[]
  collectionsMissing?: string[]
  collectionsWarning?: string
  productStatus?: string
  sizeChartStatus?: string | null
}

/** Demo Mode: real Shopify product push is disabled. */
export async function createShopifyProductFromDetail(
  _product: ProductDetail
): Promise<ShopifyProductCreateResult> {
  throw new Error('Demo Mode: Shopify disabled — use createProductOnShopify from productShopify.ts')
}
