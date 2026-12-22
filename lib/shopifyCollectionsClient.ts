import type { ShopifyCollectionOption } from '@/lib/shopifyCollections'

export type { ShopifyCollectionOption }

export async function fetchShopifyCollectionsForProductForm(storeId: string): Promise<ShopifyCollectionOption[]> {
  const params = new URLSearchParams({ storeId })
  const res = await fetch(`/api/shopify/collections?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as {
    collections?: ShopifyCollectionOption[]
    error?: string
  }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to load Shopify collections.')
  }
  return Array.isArray(payload.collections) ? payload.collections : []
}
