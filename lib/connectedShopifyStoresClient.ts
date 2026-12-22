import type { ShopifyStoreRow } from '@/lib/shopifyStores'

export async function fetchConnectedShopifyStores(): Promise<ShopifyStoreRow[]> {
  const res = await fetch('/api/shopify/stores', { cache: 'no-store', credentials: 'include' })
  const payload = (await res.json().catch(() => ({}))) as { stores?: ShopifyStoreRow[]; error?: string }
  if (!res.ok) throw new Error(payload.error || 'Could not load connected stores.')
  return Array.isArray(payload.stores) ? payload.stores : []
}
