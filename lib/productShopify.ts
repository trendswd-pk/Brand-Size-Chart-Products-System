import type { ShopifyProductCreateResult } from '@/lib/shopifyProductPush'

export type CreateProductOnShopifyInput = {
  id: string
  /** Raw base64 PNG for the linked size chart (no data-URL prefix). */
  sizeChartImageBase64?: string
  sizeChartImageFilename?: string
}

export type CreateProductOnShopifyResult = ShopifyProductCreateResult & {
  brand?: string
}

export async function createProductOnShopify(
  input: CreateProductOnShopifyInput
): Promise<CreateProductOnShopifyResult> {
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
