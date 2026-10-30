export type ProductVariantRow = {
  color: string
  size: string
  sku: string
  barcode: string
  sale_price: string
  retail_price: string
  quantity: string
}

export type ProductVariantsData = {
  colors: string[]
  color_codes: Record<string, string>
  sizes: string[]
  rows: ProductVariantRow[]
  price_adjustment: string
  discount_percent: string
}

export function emptyProductVariantsData(): ProductVariantsData {
  return { colors: [], color_codes: {}, sizes: [], rows: [], price_adjustment: '', discount_percent: '' }
}

function normalizeOptionValues(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    const value = String(item ?? '').trim()
    if (!value) continue
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out
}

function variantKey(color: string, size: string): string {
  return `${color.trim().toLowerCase()}\0${size.trim().toLowerCase()}`
}

function colorKey(color: string): string {
  return color.trim().toLowerCase()
}

function normalizeVariantRow(raw: unknown): ProductVariantRow | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const color = String(obj.color ?? '').trim()
  const size = String(obj.size ?? '').trim()
  if (!color) return null
  return {
    color,
    size,
    sku: String(obj.sku ?? '').trim(),
    barcode: String(obj.barcode ?? '').trim(),
    sale_price: String(obj.sale_price ?? '').trim(),
    retail_price: String(obj.retail_price ?? '').trim(),
    quantity: String(obj.quantity ?? '').trim(),
  }
}

/** Merge saved rows with color × size combinations. Size optional — color-only variants when no sizes. */
export function syncProductVariantRows(
  colors: string[],
  sizes: string[],
  existingRows: ProductVariantRow[]
): ProductVariantRow[] {
  if (colors.length === 0) return []

  const byKey = new Map<string, ProductVariantRow>()
  for (const row of existingRows) {
    if (!row.color.trim()) continue
    byKey.set(variantKey(row.color, row.size), row)
  }

  const sizeList = sizes.length > 0 ? sizes : ['']
  const rows: ProductVariantRow[] = []
  for (const color of colors) {
    for (const size of sizeList) {
      const key = variantKey(color, size)
      const prev = byKey.get(key)
      rows.push(
        prev ?? {
          color,
          size,
          sku: '',
          barcode: '',
          sale_price: '',
          retail_price: '',
          quantity: '',
        }
      )
    }
  }
  return rows
}

export function normalizeProductVariantsData(raw: unknown): ProductVariantsData {
  if (!raw || typeof raw !== 'object') return emptyProductVariantsData()
  const obj = raw as Record<string, unknown>
  const colors = normalizeOptionValues(obj.colors)
  const color_codes: Record<string, string> = {}
  const rawColorCodes =
    obj.color_codes && typeof obj.color_codes === 'object'
      ? (obj.color_codes as Record<string, unknown>)
      : {}
  for (const color of colors) {
    color_codes[colorKey(color)] = String(rawColorCodes[colorKey(color)] ?? '').trim()
  }
  const sizes = normalizeOptionValues(obj.sizes)

  const rawRows = Array.isArray(obj.rows) ? obj.rows : []
  const parsedRows = rawRows
    .map((row) => normalizeVariantRow(row))
    .filter((row): row is ProductVariantRow => row !== null)

  return {
    colors,
    color_codes,
    sizes,
    rows: syncProductVariantRows(colors, sizes, parsedRows),
    price_adjustment: String(obj.price_adjustment ?? '').trim(),
    discount_percent: String(obj.discount_percent ?? '').trim(),
  }
}

export function withSyncedVariantRows(data: ProductVariantsData): ProductVariantsData {
  return {
    ...data,
    rows: syncProductVariantRows(data.colors, data.sizes, data.rows),
  }
}

export function resolveSizeChartCategory(category: string): 'women' | 'kids' | null {
  const value = category.trim().toLowerCase()
  if (!value) return null
  if (value.includes('kid')) return 'kids'
  if (value.includes('women') || value.includes('woman')) return 'women'
  return null
}

export const PRODUCT_CATEGORY_OPTIONS = [
  { value: 'Women', label: 'Women' },
  { value: 'Kids', label: 'Kids' },
] as const

export type ProductCategory = (typeof PRODUCT_CATEGORY_OPTIONS)[number]['value']

export function normalizeProductCategory(value: string): ProductCategory | '' {
  const resolved = resolveSizeChartCategory(value)
  if (resolved === 'women') return 'Women'
  if (resolved === 'kids') return 'Kids'
  return ''
}

export function formatVariantLabel(row: ProductVariantRow): string {
  const size = row.size.trim()
  if (!size) return row.color
  return `${row.color} / ${size}`
}

/** Fallback SKU pattern when POS Stock has no match: {Item Code}-{Color Code}-{Size} */
export function buildVariantSku(itemCode: string, colorCode: string, size: string): string {
  const item = itemCode.trim()
  const code = colorCode.trim().toUpperCase()
  const sizeLabel = size.trim().toUpperCase()
  if (!item || !code) return ''
  const parts = [item, code]
  if (sizeLabel) parts.push(sizeLabel)
  return parts.join('-')
}

/**
 * Apply variant SKUs. Prefer full POS Stock SKU (name + color + size) when provided;
 * otherwise fall back to constructed item-code + color-code + size.
 */
export function applyVariantSkus(
  rows: ProductVariantRow[],
  itemCode: string,
  colorCodes: Record<string, string>,
  posSkuByColorSize?: Map<string, string> | null
): ProductVariantRow[] {
  return rows.map((row) => {
    const color = row.color.trim()
    const size = row.size.trim()
    const posKey = `${color.toLowerCase()}::${size.toUpperCase()}`
    const fromPos = posSkuByColorSize?.get(posKey)?.trim()
    if (fromPos) {
      return { ...row, sku: fromPos }
    }
    return {
      ...row,
      sku: buildVariantSku(itemCode, colorCodes[colorKey(row.color)] ?? '', row.size),
    }
  })
}

export function countProductVariants(data: ProductVariantsData): number {
  return data.rows.length
}
