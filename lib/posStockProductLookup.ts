import { fetchPosStockItemsForLookup, type PosStockItem } from '@/lib/posStock'
import { normalizeProductCategory } from '@/lib/productVariants'

export function normalizePosStockName(value: string | null | undefined): string {
  return String(value ?? '').trim().toLowerCase()
}

export function filterPosStockByName(items: PosStockItem[], itemCode: string): PosStockItem[] {
  const key = normalizePosStockName(itemCode)
  if (!key) return []
  return items.filter((item) => normalizePosStockName(item.name) === key)
}

function uniqueNonEmptyValues(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of values) {
    const trimmed = value.trim()
    if (!trimmed) continue
    const lookup = trimmed.toLowerCase()
    if (seen.has(lookup)) continue
    seen.add(lookup)
    out.push(trimmed)
  }
  return out
}

export function extractColorCodeFromPosRow(itemCode: string, sku: string): string {
  const item = itemCode.trim().toUpperCase()
  const skuUpper = sku.trim().toUpperCase()
  if (!item || !skuUpper.startsWith(item)) return ''
  const rest = skuUpper.slice(item.length).replace(/^-/, '')
  const parts = rest.split('-').filter(Boolean)
  return parts[0] ?? ''
}

export type PosStockNameMatchSummary = {
  stuff: string
  product_type: string
  retail_price: number | null
  discount_percent: number | null
  category: string
  colors: string[]
  sizes: string[]
  color_codes: Record<string, string>
  rows: PosStockItem[]
}

export function summarizePosStockByName(items: PosStockItem[], itemCode: string): PosStockNameMatchSummary | null {
  const rows = filterPosStockByName(items, itemCode)
  if (rows.length === 0) return null

  const first = rows[0]
  const colors = uniqueNonEmptyValues(rows.map((row) => row.color))
  const sizes = uniqueNonEmptyValues(rows.map((row) => row.size))

  const color_codes: Record<string, string> = {}
  for (const color of colors) {
    const colorKey = color.trim().toLowerCase()
    const row = rows.find((entry) => entry.color.trim().toLowerCase() === colorKey)
    const code = row ? extractColorCodeFromPosRow(itemCode, row.sku) : ''
    if (code) color_codes[colorKey] = code.toUpperCase()
  }

  const retailRow = rows.find((row) => row.base_price !== null) ?? first
  const discountRow = rows.find((row) => row.discount_percent !== null) ?? first

  return {
    stuff: first.stuff ?? '',
    product_type: first.product_type ?? '',
    retail_price: retailRow.base_price,
    discount_percent: discountRow.discount_percent,
    category: first.category ?? '',
    colors,
    sizes,
    color_codes,
    rows,
  }
}

export async function lookupPosStockByItemCode(itemCode: string): Promise<PosStockNameMatchSummary | null> {
  const trimmed = itemCode.trim()
  if (!trimmed) return null
  const items = await fetchPosStockItemsForLookup()
  return summarizePosStockByName(items, trimmed)
}

export function mapPosStockCategoryToProduct(category: string): string {
  return normalizeProductCategory(category) || category.trim()
}
