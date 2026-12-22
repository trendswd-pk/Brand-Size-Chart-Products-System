import { normalizeBrandKey, resolveStoreForPosBrand } from '@/lib/shopifyBrandMatch'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'

export type SizeChartBrandOption = {
  brand: string
  storeName: string
}

/** Map a POS Brand onto a catalog option (exact, then unique prefix). */
export function matchBrandToCatalogOption(
  brand: string,
  options: Array<{ brand: string }>
): string {
  const trimmed = String(brand ?? '').trim()
  if (!trimmed) return ''
  const key = normalizeBrandKey(trimmed)
  const exact = options.find((option) => normalizeBrandKey(option.brand) === key)
  if (exact) return exact.brand
  if (key.length >= 3) {
    const prefix = options.filter((option) => {
      const optionKey = normalizeBrandKey(option.brand)
      if (optionKey.length < 3) return false
      return optionKey.startsWith(key) || key.startsWith(optionKey)
    })
    if (prefix.length === 1) return prefix[0].brand
  }
  return trimmed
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
