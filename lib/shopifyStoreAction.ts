import { runWithShopifyStoreDomain } from '@/lib/shopifyStoreContext'
import { getShopifyStoreByIdServer } from '@/lib/shopifyStoresServer'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'

export function readShopifyStoreId(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export async function withConnectedShopifyStore<T>(
  storeIdRaw: unknown,
  fn: (store: ShopifyStoreRow) => Promise<T>
): Promise<{ store: ShopifyStoreRow; result: T }> {
  const storeId = readShopifyStoreId(storeIdRaw)
  if (!storeId) {
    throw new Error('Select a connected Shopify store.')
  }
  const store = await getShopifyStoreByIdServer(storeId)
  const result = await runWithShopifyStoreDomain(store.domain, () => fn(store))
  return { store, result }
}

export function shopifyStoreErrorStatus(message: string): number {
  if (
    message === 'Select a connected Shopify store.' ||
    message === 'Select a Brand before pushing to Shopify.' ||
    message.includes('is not connected')
  ) {
    return 400
  }
  return 500
}
