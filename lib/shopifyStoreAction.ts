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
    message === 'Select a Brand on this size chart before updating Shopify.' ||
    message === 'Select a Brand first.' ||
    message === 'Connect a Shopify store in Settings → Shopify Stores first.' ||
    message === 'This product has no Item Code, so Brand cannot be matched to a Shopify store.' ||
    message.startsWith('POS Brand was not found for Item Code') ||
    message.includes('does not uniquely match a connected Shopify store') ||
    message.includes('is not connected')
  ) {
    return 400
  }
  return 500
}
