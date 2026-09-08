import type { ProductDetail } from '@/lib/productDetails'

export type ShopifyProductCreateResult = {
  productId: string
  handle: string
  title: string
  adminUrl: string
}

/** Demo Mode: real Shopify product push is disabled. */
export async function createShopifyProductFromDetail(
  _product: ProductDetail
): Promise<ShopifyProductCreateResult> {
  throw new Error('Demo Mode: Shopify disabled — use createProductOnShopify from productShopify.ts')
}
