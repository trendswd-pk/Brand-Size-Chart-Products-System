import type { ShopifyProductCreateResult } from '@/lib/shopifyProductPush'

export type CreateProductOnShopifyResult = ShopifyProductCreateResult

export async function createProductOnShopify(input: { id: string }): Promise<CreateProductOnShopifyResult> {
  const res = await fetch('/api/shopify/create-product', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

  const payload = (await res.json().catch(() => ({}))) as CreateProductOnShopifyResult & { error?: string }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to create product on Shopify.')
  }

  return payload
}
