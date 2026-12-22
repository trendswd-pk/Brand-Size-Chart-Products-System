import type { PosStockItem } from '@/lib/posStock'
import { normalizeProductCategory } from '@/lib/productVariants'

export function normalizePosStockName(value: string | null | undefined): string {
  return String(value ?? '').trim().toLowerCase()
}

export function filterPosStockByName(items: PosStockItem[], itemCode: string): PosStockItem[] {
  const key = normalizePosStockName(itemCode)
  if (!key) return []
  return items.filter((item) => normalizePosStockName(item.name) === key)
}

/** Lookup key for POS → variant SKU: color name + size label. */
export function posStockVariantColorSizeKey(color: string, size: string): string {
  return `${color.trim().toLowerCase()}::${size.trim().toUpperCase()}`
}

export type PosStockVariantMatch = {
  sku: string
  barcode: string
  retail_price: number | null
  sale_price: number | null
  quantity: number | null
}

function finiteOrNull(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return null
  return Number(value)
}

/**
 * Full POS Stock variant fields keyed by color + size for an item name.
 * Prefer this over constructing SKUs — POS SKUs can include extra segments
 * (e.g. `…-FTF-N.BLU-S`), and sale / retail / qty come from the same row.
 */
export function buildPosStockVariantDetailsIndexFromRows(rows: PosStockItem[]): Map<string, PosStockVariantMatch> {
  const map = new Map<string, PosStockVariantMatch>()
  for (const row of rows) {
    const color = row.color.trim()
    const size = row.size.trim()
    if (!color || !size) continue
    const key = posStockVariantColorSizeKey(color, size)
    if (map.has(key)) continue
    const qty = finiteOrNull(row.quantity)
    map.set(key, {
      sku: row.sku.trim(),
      barcode: row.barcode.trim(),
      retail_price: finiteOrNull(row.base_price),
      sale_price: finiteOrNull(row.sale_price),
      quantity: qty === null ? null : Math.trunc(qty),
    })
  }
  return map
}

export function buildPosStockVariantDetailsIndex(
  items: PosStockItem[],
  itemCode: string
): Map<string, PosStockVariantMatch> {
  return buildPosStockVariantDetailsIndexFromRows(filterPosStockByName(items, itemCode))
}

export function buildPosStockVariantSkuIndexFromRows(rows: PosStockItem[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const [key, match] of buildPosStockVariantDetailsIndexFromRows(rows)) {
    if (match.sku) map.set(key, match.sku)
  }
  return map
}

export function buildPosStockVariantSkuIndex(items: PosStockItem[], itemCode: string): Map<string, string> {
  return buildPosStockVariantSkuIndexFromRows(filterPosStockByName(items, itemCode))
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

/** Unique POS Stock Name values (case-insensitive), sorted for dropdowns. */
export function uniquePosStockNames(items: PosStockItem[]): string[] {
  return uniqueNonEmptyValues(items.map((item) => item.name)).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })
  )
}

/** Typeahead: unique POS Stock names matching `query` (server search — no full table download). */
export async function searchUniquePosStockNames(query: string, limit = 40): Promise<string[]> {
  const q = String(query ?? '').trim()
  if (!q) return []
  const res = await fetch(
    `/api/pos-stock/names?q=${encodeURIComponent(q)}&limit=${Math.min(Math.max(limit, 1), 80)}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    }
  )
  const payload = (await res.json().catch(() => ({}))) as { names?: string[]; error?: string }
  if (!res.ok || !Array.isArray(payload.names)) {
    throw new Error(payload.error || 'Failed to search POS Stock names.')
  }
  return payload.names
}

/**
 * Color code from POS SKU: segment immediately before the trailing size.
 * e.g. `K2P16546-IG-KD-FTF-N.BLU-L` → `N.BLU` (last = size `L` / `22` / `26`…).
 */
export function extractColorCodeFromPosRow(itemCode: string, sku: string): string {
  void itemCode
  const skuUpper = sku.trim().toUpperCase()
  if (!skuUpper) return ''
  const parts = skuUpper.split('-').filter(Boolean)
  if (parts.length < 2) return ''
  return parts[parts.length - 2] ?? ''
}

export type PosStockNameMatchSummary = {
  brand: string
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

/** Most common non-empty Brand across POS Stock rows for one Name. */
export function posStockBrandFromRows(rows: PosStockItem[]): string {
  const counts = new Map<string, { brand: string; count: number }>()
  for (const row of rows) {
    const brand = String(row.brand ?? '').trim()
    if (!brand) continue
    const key = brand.toLowerCase()
    const existing = counts.get(key)
    if (existing) existing.count += 1
    else counts.set(key, { brand, count: 1 })
  }
  let best: { brand: string; count: number } | null = null
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) best = entry
  }
  return best?.brand ?? ''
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
    brand: posStockBrandFromRows(rows) || String(first.brand ?? '').trim(),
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

/** Load POS Stock rows for one Name (server filter — does not download the full catalog). */
export async function fetchPosStockRowsByName(name: string): Promise<PosStockItem[]> {
  const trimmed = String(name ?? '').trim()
  if (!trimmed) return []
  const res = await fetch(`/api/pos-stock/by-name?name=${encodeURIComponent(trimmed)}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as { items?: PosStockItem[]; error?: string }
  if (!res.ok || !Array.isArray(payload.items)) {
    throw new Error(payload.error || 'Failed to load POS Stock rows for this name.')
  }
  return payload.items
}

export async function lookupPosStockByItemCode(
  itemCode: string,
  _options?: { force?: boolean }
): Promise<PosStockNameMatchSummary | null> {
  const trimmed = itemCode.trim()
  if (!trimmed) return null
  // Never fall back to a full-catalog dump (45k+ rows / hundreds of Supabase calls).
  const rows = await fetchPosStockRowsByName(trimmed)
  return summarizePosStockByName(rows, trimmed)
}

export function mapPosStockCategoryToProduct(category: string): string {
  return normalizeProductCategory(category) || category.trim()
}
