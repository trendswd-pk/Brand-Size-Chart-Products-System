import { resolveStoreForPosBrand } from '@/lib/shopifyBrandMatch'
import { posStockBrandFromRows } from '@/lib/posStockProductLookup'
import { fetchPosStockRowsByNameServer } from '@/lib/posStockServer'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'
import { listShopifyStoresServer } from '@/lib/shopifyStoresServer'

export async function resolveShopifyStoreForBrand(brandRaw: string): Promise<ShopifyStoreRow> {
  const brand = String(brandRaw ?? '').trim()
  if (!brand) {
    throw new Error('Select a Brand first.')
  }
  const stores = await listShopifyStoresServer()
  if (stores.length === 0) {
    throw new Error('Connect a Shopify store in Settings → Shopify Stores first.')
  }
  const store = resolveStoreForPosBrand(brand, stores)
  if (!store) {
    throw new Error(`Brand "${brand}" does not uniquely match a connected Shopify store.`)
  }
  return store
}

export async function resolveShopifyStoreForProductItemCode(itemCode: string): Promise<{
  brand: string
  store: ShopifyStoreRow
}> {
  const code = String(itemCode ?? '').trim()
  if (!code) {
    throw new Error('This product has no Item Code, so Brand cannot be matched to a Shopify store.')
  }
  const rows = await fetchPosStockRowsByNameServer(code)
  const brand = posStockBrandFromRows(rows)
  if (!brand) {
    throw new Error(`POS Brand was not found for Item Code "${code}".`)
  }
  const store = await resolveShopifyStoreForBrand(brand)
  return { brand, store }
}
