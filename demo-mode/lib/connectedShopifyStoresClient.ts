import { listDemoShopifyStores, type ShopifyStoreRow } from '@/lib/shopifyStores'

export async function fetchConnectedShopifyStores(): Promise<ShopifyStoreRow[]> {
  return listDemoShopifyStores()
}

export function requireDemoShopifyStore(storeId: string) {
  const id = String(storeId ?? '').trim()
  if (!id) throw new Error('Select a connected Shopify store.')
  const store = listDemoShopifyStores().find((row) => row.id === id)
  if (!store) throw new Error('Selected Shopify store is not connected.')
  return store
}
