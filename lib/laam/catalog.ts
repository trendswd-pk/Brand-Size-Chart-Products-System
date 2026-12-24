import womenCatalog from '@/lib/laam/catalog-women.json'
import kidsCatalog from '@/lib/laam/catalog-kids.json'
import { normalizeBrandKey } from '@/lib/shopifyBrandMatch'
import type { LaamBrandKey, LaamCatalog, LaamCategory, LaamNamedId } from '@/lib/laam/types'

export const LAAM_BRANDS: Record<LaamBrandKey, { key: LaamBrandKey; label: string; catalogName: string }> = {
  shaposh: { key: 'shaposh', label: 'SHAPOSH', catalogName: 'Shaposh' },
  subrang: { key: 'subrang', label: 'SUBRANG', catalogName: 'Sub Rang' },
}

/** Temporary dummy images used when a product has no Laam image URLs yet. Laam counts unique URLs. */
export const LAAM_BRAND_DUMMY_IMAGE_URLS: Record<LaamBrandKey, string[]> = {
  shaposh: [
    'https://shaposh.com/cdn/shop/files/for_website_b079d4d9-1688-429b-9e63-8089a09b84e0.png?v=1701945230',
    'https://shaposh.com/cdn/shop/files/shaposhpk-logo-1637133278.png?v=1689673496',
    'https://shaposh.com/cdn/shop/files/Sale_Desktop_fba0e448-cbf5-40f0-92b1-5c778ab2d7bc.jpg?v=1797830191',
  ],
  subrang: [
    'https://subrang.com.pk/cdn/shop/files/Artboard_1_copy.png?v=1795596716',
    'https://subrang.com.pk/cdn/shop/files/Sale_Desktop.jpg?v=1796384887',
    'https://subrang.com.pk/cdn/shop/files/Sale-Slider_Mob_638_x_870.jpg?v=1796384888',
  ],
}

export function laamDummyImageUrlList(brand: LaamBrandKey): string[] {
  return [...LAAM_BRAND_DUMMY_IMAGE_URLS[brand]]
}

export function laamDummyImageUrls(brand: LaamBrandKey): string {
  return laamDummyImageUrlList(brand)
    .map((url) => `${url},`)
    .join('\n')
}

export function getLaamCatalog(category: LaamCategory): LaamCatalog {
  return (category === 'Kids' ? kidsCatalog : womenCatalog) as LaamCatalog
}

export function laamBrandFromKey(brand: LaamBrandKey) {
  return LAAM_BRANDS[brand]
}

export function posBrandMatchesLaamBrand(posBrand: string, brand: LaamBrandKey): boolean {
  const key = normalizeBrandKey(posBrand)
  if (brand === 'shaposh') return key === 'shaposh'
  return key === 'subrang'
}

export function findNamedId(list: LaamNamedId[], value: string): LaamNamedId | null {
  const needle = value.trim().toLowerCase()
  if (!needle) return null
  return list.find((item) => String(item.name).trim().toLowerCase() === needle) ?? null
}

export function defaultLaamSizechart(category: LaamCategory, _brand: LaamBrandKey): string {
  if (category === 'Kids') return 'Kids_Size_Chart'
  return 'Kurta Set'
}

export function defaultLaamStore(brand: LaamBrandKey): string {
  return brand === 'shaposh' ? 'Shaposh' : 'Sub Rang'
}

export function laamExportOptionsPayload(category: LaamCategory, brand: LaamBrandKey) {
  const catalog = getLaamCatalog(category)
  return {
    category,
    brand,
    brandLabel: LAAM_BRANDS[brand].label,
    catalogBrand: LAAM_BRANDS[brand].catalogName,
    stores: catalog.stores[brand],
    sizecharts: catalog.sizecharts,
    seasons: catalog.attributes.season.options,
    productTypes: catalog.attributes.productType.options,
    cod: catalog.cod,
    defaults: {
      store: defaultLaamStore(brand),
      sizechart: defaultLaamSizechart(category, brand),
      cod: 'Yes',
      season: 'All Season',
      productType: 'Festive/Party Wear',
      handlingDays: '6',
      sellAhead: '1',
    },
  }
}
