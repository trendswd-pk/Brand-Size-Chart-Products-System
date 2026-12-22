import { resolveStoreForPosBrand } from '@/lib/shopifyBrandMatch'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'

export type SizeChartBrandOption = {
  brand: string
  storeName: string
}

export async function fetchSizeChartBrandCatalog(): Promise<{
  brands: string[]
  stores: ShopifyStoreRow[]
  options: SizeChartBrandOption[]
}> {
  const res = await fetch('/api/shopify/stores?posBrands=1', { cache: 'no-store', credentials: 'include' })
  const payload = (await res.json().catch(() => ({}))) as {
    brands?: string[]
    stores?: ShopifyStoreRow[]
    error?: string
  }
  if (!res.ok) throw new Error(payload.error || 'Could not load Brands.')

  const stores = Array.isArray(payload.stores) ? payload.stores : []
  const brands = Array.isArray(payload.brands) ? payload.brands.map((brand) => String(brand ?? '').trim()).filter(Boolean) : []
  const fromMatched = stores.flatMap((store) =>
    (store.matchedBrands ?? []).map((brand) => ({
      brand,
      storeName: store.shop_name || store.domain,
    }))
  )
  const options =
    fromMatched.length > 0
      ? fromMatched.sort((a, b) => a.brand.localeCompare(b.brand))
      : brands
          .map((brand) => {
            const store = resolveStoreForPosBrand(brand, stores)
            return {
              brand,
              storeName: store ? store.shop_name || store.domain : '',
            }
          })
          .sort((a, b) => a.brand.localeCompare(b.brand))

  return { brands, stores, options }
}

export function resolveStoreForSizeChartBrand(
  brand: string,
  stores: ShopifyStoreRow[]
): ShopifyStoreRow | null {
  return resolveStoreForPosBrand(String(brand ?? '').trim(), stores)
}
