import type { ProductDescriptionData } from '@/lib/productDescriptionHtml'
import type { SizeChart } from '@/lib/sizeCharts'
import { normalizeBrandKey } from '@/lib/shopifyBrandMatch'
import { normalizeSizeLabel, type GarmentTypeRow } from '@/lib/sizeVariants'

/**
 * Digits for chart/title matching from the pre-dash token:
 * - digits-only → as-is
 * - has letters → only the number after the last letter (e.g. `K2P16551` → `16551`, not `216551`)
 */
export function itemCodeTrailingNumber(itemCode: string): string {
  const raw = String(itemCode ?? '').trim()
  if (!raw) return ''
  const head = (raw.split('-')[0] ?? '').trim()
  if (!head) return ''
  if (/^\d+$/.test(head)) return head
  return head.match(/[A-Za-z](\d+)$/)?.[1] ?? ''
}

/**
 * Search keys for linking a product Item Code / POS Name to a size chart article code.
 * Order: full name → token before first dash → trailing number after last letter.
 * e.g. `K2P16551-IG-KD` → `K2P16551-IG-KD`, `K2P16551`, `16551`
 */
export function itemCodeSizeChartSearchKeys(itemCode: string): string[] {
  const raw = String(itemCode ?? '').trim()
  if (!raw) return []
  const keys: string[] = []
  const add = (value: string) => {
    const trimmed = value.trim()
    if (!trimmed) return
    const norm = trimmed.toUpperCase()
    if (keys.some((key) => key.toUpperCase() === norm)) return
    keys.push(trimmed)
  }
  add(raw)
  const head = raw.split('-')[0] ?? ''
  add(head)
  add(itemCodeTrailingNumber(raw))
  return keys
}

/** True when a size chart belongs to the selected product Brand. Charts with no Brand stay visible as a fallback. */
export function sizeChartMatchesBrand(
  chartBrand: string | null | undefined,
  selectedBrand: string | null | undefined
): boolean {
  const selectedKey = normalizeBrandKey(selectedBrand)
  if (!selectedKey) return false
  const chartKey = normalizeBrandKey(chartBrand)
  if (!chartKey) return true
  return chartKey === selectedKey
}

/** First exact article_code match (case-insensitive) for the item-code search keys. */
export function findSizeChartForItemCode<T extends { id: string; article_code: string; brand?: string }>(
  charts: T[],
  itemCode: string,
  brand?: string
): T | null {
  const keys = itemCodeSizeChartSearchKeys(itemCode).map((key) => key.toUpperCase())
  if (keys.length === 0 || charts.length === 0) return null
  const scoped =
    brand === undefined
      ? charts
      : charts.filter((chart) => sizeChartMatchesBrand(chart.brand, brand))
  if (scoped.length === 0) return null
  for (const key of keys) {
    const match = scoped.find((chart) => chart.article_code.trim().toUpperCase() === key)
    if (match) return match
  }
  return null
}

/** Prefer classic Small (`S`), then `XS`, then the smallest selected label. */
export function resolveSmallSizeLabel(selectedSizes: string[]): string | null {
  const sizes = [...new Set(selectedSizes.map((s) => normalizeSizeLabel(s)).filter(Boolean))]
  if (sizes.length === 0) return null
  if (sizes.includes('S')) return 'S'
  if (sizes.includes('XS')) return 'XS'
  const smallNamed = sizes.find((s) => /^SMALL$/i.test(s) || /^SM$/i.test(s))
  if (smallNamed) return smallNamed
  // Numeric kids sizes: smallest number wins.
  const numeric = sizes
    .map((s) => ({ s, n: Number(s.replace(/[^0-9.]/g, '')) }))
    .filter((entry) => Number.isFinite(entry.n) && entry.n > 0)
  if (numeric.length > 0) {
    numeric.sort((a, b) => a.n - b.n)
    return numeric[0].s
  }
  return sizes[0] ?? null
}

export function formatSizeChartMeasureForDescription(raw: string): string {
  const value = String(raw ?? '').trim()
  if (!value) return ''
  if (/inches/i.test(value)) return value
  if (/"\s*$/.test(value)) return `${value} inches`
  if (/^\d+(\.\d+)?$/.test(value)) return `${value}" inches`
  return value
}

/** First number in a measure string (e.g. `6" inches` → 6). */
export function parseMeasureNumber(raw: string): number | null {
  const match = String(raw ?? '').trim().match(/(\d+(\.\d+)?)/)
  if (!match) return null
  const n = Number(match[1])
  return Number.isFinite(n) ? n : null
}

/** Bottom open values under 10" stay blank — fill manually when needed. */
export function shouldAutofillBottomOpenMeasure(raw: string): boolean {
  const n = parseMeasureNumber(raw)
  if (n === null) return false
  return n >= 10
}

function measurementForSize(
  chart: SizeChart,
  garmentSlug: string,
  sizeLabel: string,
  fieldKey: string
): string {
  const perGarment = chart.measurements[garmentSlug] ?? {}
  const direct = perGarment[sizeLabel]
  if (direct) return String(direct[fieldKey] ?? '').trim()
  const matchKey = Object.keys(perGarment).find(
    (key) => normalizeSizeLabel(key) === normalizeSizeLabel(sizeLabel)
  )
  if (!matchKey) return ''
  return String(perGarment[matchKey]?.[fieldKey] ?? '').trim()
}

/**
 * From a linked size chart: select the same garment types, and fill length fields
 * from the Small size (shirt → length, bottom → bottom/open).
 * Kids category: never auto-fill top or bottom lengths (fields stay empty / hidden in the form).
 */
export function buildDescriptionPrefillFromSizeChart(
  chart: SizeChart,
  garmentTypeRows: GarmentTypeRow[],
  options?: { category?: 'women' | 'kids' | null }
): Pick<ProductDescriptionData, 'selected_garment_types' | 'garment_lengths'> {
  const chartSlugs = new Set(chart.garment_types.map((slug) => String(slug).trim().toLowerCase()))
  const selected_garment_types = garmentTypeRows
    .map((row) => row.slug)
    .filter((slug) => chartSlugs.has(slug))

  const garment_lengths: Record<string, string> = {}
  const skipLengths = options?.category === 'kids' || chart.category === 'kids'
  if (skipLengths) {
    return { selected_garment_types, garment_lengths }
  }

  for (const row of garmentTypeRows) {
    if (!chartSlugs.has(row.slug)) continue
    const small = resolveSmallSizeLabel(chart.selected_sizes[row.slug] ?? [])
    if (!small) continue

    if (row.measurement_profile === 'shirt') {
      const length = measurementForSize(chart, row.slug, small, 'length')
      if (length) garment_lengths[row.slug] = formatSizeChartMeasureForDescription(length)
    } else if (row.measurement_profile === 'bottom') {
      const bottom =
        measurementForSize(chart, row.slug, small, 'bottom') ||
        measurementForSize(chart, row.slug, small, 'length')
      // Skip tiny open-at-bottom values (< 10) so staff can enter manually.
      if (bottom && shouldAutofillBottomOpenMeasure(bottom)) {
        garment_lengths[row.slug] = formatSizeChartMeasureForDescription(bottom)
      }
    } else if (row.measurement_profile === 'dupatta') {
      const length = measurementForSize(chart, row.slug, small, 'length')
      if (length) garment_lengths[row.slug] = formatSizeChartMeasureForDescription(length)
    }
  }

  return { selected_garment_types, garment_lengths }
}
