import type { ShopifyProductOption } from '@/lib/shopifyProducts'

export type { ShopifyProductOption }

export async function fetchShopifyProductsForSizeChartUpdate(
  search = ''
): Promise<ShopifyProductOption[]> {
  const params = new URLSearchParams()
  const q = search.trim()
  if (q) params.set('q', q)
  const qs = params.toString()
  const res = await fetch(`/api/shopify/products${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as {
    products?: ShopifyProductOption[]
    error?: string
  }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to load Shopify products.')
  }
  return Array.isArray(payload.products) ? payload.products : []
}
