import type { ShopifyProductOption, ShopifyProductWithCollections } from '@/lib/shopifyProducts'

export type { ShopifyProductOption, ShopifyProductWithCollections }

export async function fetchShopifyProductsForSizeChartUpdate(
  search = '',
  storeId: string
): Promise<ShopifyProductOption[]> {
  const params = new URLSearchParams({ storeId })
  const q = search.trim()
  if (q) params.set('q', q)
  const res = await fetch(`/api/shopify/products?${params.toString()}`, {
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

/** Search Shopify products that already have collections (for Load collection). */
export async function searchShopifyProductsWithCollections(
  search: string,
  storeId: string
): Promise<ShopifyProductWithCollections[]> {
  const q = search.trim()
  if (!q) return []
  const params = new URLSearchParams({ q, storeId })
  const res = await fetch(`/api/shopify/products-collections?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as {
    products?: ShopifyProductWithCollections[]
    error?: string
  }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to search Shopify products.')
  }
  return Array.isArray(payload.products) ? payload.products : []
}
