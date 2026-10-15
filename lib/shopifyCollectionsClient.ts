import type { ShopifyCollectionOption } from '@/lib/shopifyCollections'

export type { ShopifyCollectionOption }

export async function fetchShopifyCollectionsForProductForm(): Promise<ShopifyCollectionOption[]> {
  const res = await fetch('/api/shopify/collections', {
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
