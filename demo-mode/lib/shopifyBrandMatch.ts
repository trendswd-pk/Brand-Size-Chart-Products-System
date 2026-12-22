import type { ShopifyStoreRow } from '@/lib/shopifyStores'

export function normalizeBrandKey(value: string | null | undefined): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
}

function storeMatchLabels(store: Pick<ShopifyStoreRow, 'shop_name' | 'domain'>): string[] {
  const domainHandle = String(store.domain ?? '')
    .replace(/\.myshopify\.com$/i, '')
    .trim()
  return [store.shop_name, store.domain, domainHandle].map((value) => String(value ?? '').trim()).filter(Boolean)
}

function brandLabelScore(brand: string, label: string): number {
  const brandKey = normalizeBrandKey(brand)
  const labelKey = normalizeBrandKey(label)
  if (brandKey.length < 3 || labelKey.length < 3) return 0
  if (labelKey === brandKey) return 100
  if (labelKey.startsWith(brandKey) || brandKey.startsWith(labelKey)) return 80
  if (labelKey.includes(brandKey) || brandKey.includes(labelKey)) return 60
  return 0
}

export function scoreBrandAgainstStore(
  brand: string,
  store: Pick<ShopifyStoreRow, 'shop_name' | 'domain'>
): number {
  return Math.max(0, ...storeMatchLabels(store).map((label) => brandLabelScore(brand, label)))
}

export function brandMatchesShopifyVendor(brand: string, vendor: string | null | undefined): boolean {
  return brandLabelScore(brand, String(vendor ?? '')) > 0
}

/** Best unique store for a POS Brand, or null when unmatched or tied. */
export function resolveStoreForPosBrand<T extends Pick<ShopifyStoreRow, 'id' | 'shop_name' | 'domain'>>(
  brand: string,
  stores: T[]
): T | null {
  const scored = stores
    .map((store) => ({ store, score: scoreBrandAgainstStore(brand, store) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)

  if (scored.length === 0) return null
  if (scored.length > 1 && scored[0].score === scored[1].score) return null
  return scored[0].store
}

export function matchedBrandsForStore(
  store: Pick<ShopifyStoreRow, 'id' | 'shop_name' | 'domain'>,
  brands: string[],
  stores: Array<Pick<ShopifyStoreRow, 'id' | 'shop_name' | 'domain'>>
): string[] {
  const unique = [...new Set(brands.map((brand) => String(brand ?? '').trim()).filter(Boolean))]
  return unique.filter((brand) => resolveStoreForPosBrand(brand, stores)?.id === store.id).sort((a, b) => a.localeCompare(b))
}
