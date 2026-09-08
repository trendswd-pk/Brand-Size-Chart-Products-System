import type { ShopifyProductCreateResult } from '@/lib/shopifyProductPush'

export type CreateProductOnShopifyResult = ShopifyProductCreateResult & {
  ok: true
  demo: true
}

/** Demo Mode: no network — returns a mock Shopify create success. */
export async function createProductOnShopify(input: { id: string }): Promise<CreateProductOnShopifyResult> {
  const handle = `demo-product-${String(input.id).slice(0, 12)}`
  return {
    ok: true,
    demo: true,
    productId: `gid://shopify/Product/demo-${input.id}`,
    handle,
    title: 'Demo Shopify Product',
    adminUrl: '#',
  }
}
