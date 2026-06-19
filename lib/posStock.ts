import { supabase } from './supabase'
import { formatProductPrice } from './productDetails'

export type PosStockItem = {
  id: string
  name: string
  sku: string
  barcode: string
  category: string
  product_type: string
  size: string
  color: string
  stuff: string
  quantity: number
  base_price: number | null
  discount_percent: number | null
  sale_price: number | null
  created_at: string
  updated_at: string
}

export type PosStockInput = {
  name: string
  sku?: string
  barcode?: string
  category?: string
  product_type?: string
  size?: string
  color?: string
  stuff?: string
  quantity?: string | number | null
  base_price?: string | number | null
  discount_percent?: string | number | null
  sale_price?: string | number | null
}

const POS_STOCK_SELECT =
  'id, name, sku, barcode, category, product_type, size, color, stuff, quantity, base_price, discount_percent, sale_price, created_at, updated_at'

const POS_STOCK_FETCH_PAGE_SIZE = 1000

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
}

function parseQuantity(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0
  const n = Number(String(value).replace(/,/g, '').trim())
  if (!Number.isFinite(n) || n < 0) {
    throw new Error('Quantity must be zero or greater.')
  }
  return Math.trunc(n)
}

function parsePrice(value: unknown, label: string): number | null {
  if (value === null || value === undefined) return null
  const raw = String(value).trim()
  if (!raw) return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} must be a valid number.`)
  return Math.round(n * 100) / 100
}

function rowToPosStockItem(row: Record<string, unknown>): PosStockItem {
  const base = row.base_price
  const discount = row.discount_percent
  const sale = row.sale_price
  return {
    id: String(row.id ?? ''),
    name: parseOptionalText(row.name),
    sku: parseOptionalText(row.sku),
    barcode: parseOptionalText(row.barcode),
    category: parseOptionalText(row.category),
    product_type: parseOptionalText(row.product_type),
    size: parseOptionalText(row.size),
    color: parseOptionalText(row.color),
    stuff: parseOptionalText(row.stuff),
    quantity: Number(row.quantity ?? 0),
    base_price: base === null || base === undefined || base === '' ? null : Number(base),
    discount_percent: discount === null || discount === undefined || discount === '' ? null : Number(discount),
    sale_price: sale === null || sale === undefined || sale === '' ? null : Number(sale),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

function buildPayload(input: PosStockInput) {
  const name = parseOptionalText(input.name)
  if (!name) throw new Error('Name is required.')
  return {
    name,
    sku: parseOptionalText(input.sku),
    barcode: parseOptionalText(input.barcode),
    category: parseOptionalText(input.category),
    product_type: parseOptionalText(input.product_type),
    size: parseOptionalText(input.size),
    color: parseOptionalText(input.color),
    stuff: parseOptionalText(input.stuff),
    quantity: parseQuantity(input.quantity ?? 0),
    base_price: parsePrice(input.base_price, 'Base price'),
    discount_percent: parsePrice(input.discount_percent, 'Discount percent'),
    sale_price: parsePrice(input.sale_price, 'Sale price'),
  }
}

export function formatPosStockPrice(value: number | null): string {
  return formatProductPrice(value)
}

export function formatPosStockDiscount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${formatProductPrice(value)}%`
}

export async function fetchPosStockItems(): Promise<PosStockItem[]> {
  const all: PosStockItem[] = []
  let from = 0

  while (true) {
    const { data, error } = await supabase
      .from('pos_stock')
      .select(POS_STOCK_SELECT)
      .order('name', { ascending: true })
      .order('sku', { ascending: true })
      .range(from, from + POS_STOCK_FETCH_PAGE_SIZE - 1)

    if (error) throw new Error(error.message)

    const batch = (data ?? []).map((row) => rowToPosStockItem(row as Record<string, unknown>))
    all.push(...batch)

    if (batch.length < POS_STOCK_FETCH_PAGE_SIZE) break
    from += POS_STOCK_FETCH_PAGE_SIZE
  }

  return all
}

export async function createPosStockItem(input: PosStockInput): Promise<PosStockItem> {
  const payload = buildPayload(input)
  const { data, error } = await supabase.from('pos_stock').insert(payload).select(POS_STOCK_SELECT).single()
  if (error) throw new Error(error.message)
  return rowToPosStockItem(data as Record<string, unknown>)
}

export type PosStockBulkInsertResult = {
  inserted: number
  skipped: number
  errors: string[]
}

export async function createPosStockItems(
  inputs: PosStockInput[],
  onProgress?: (inserted: number, total: number) => void
): Promise<PosStockBulkInsertResult> {
  if (inputs.length === 0) return { inserted: 0, skipped: 0, errors: [] }

  const payloads: ReturnType<typeof buildPayload>[] = []
  const buildErrors: string[] = []

  inputs.forEach((input, index) => {
    try {
      payloads.push(buildPayload(input))
    } catch (err) {
      buildErrors.push(`Row ${index + 2}: ${err instanceof Error ? err.message : 'Invalid row.'}`)
    }
  })

  if (payloads.length === 0) {
    throw new Error(buildErrors[0] ?? 'No valid rows to import.')
  }

  const chunkSize = 100
  let inserted = 0
  onProgress?.(0, payloads.length)

  for (let i = 0; i < payloads.length; i += chunkSize) {
    const chunk = payloads.slice(i, i + chunkSize)
    const { error } = await supabase.from('pos_stock').insert(chunk)
    if (error) throw new Error(error.message)
    inserted += chunk.length
    onProgress?.(inserted, payloads.length)
  }

  return {
    inserted,
    skipped: inputs.length - payloads.length,
    errors: buildErrors,
  }
}

export async function updatePosStockItem(id: string, input: PosStockInput): Promise<PosStockItem> {
  const payload = buildPayload(input)
  const { data, error } = await supabase
    .from('pos_stock')
    .update(payload)
    .eq('id', id)
    .select(POS_STOCK_SELECT)
    .single()
  if (error) throw new Error(error.message)
  return rowToPosStockItem(data as Record<string, unknown>)
}

export async function deletePosStockItem(id: string): Promise<void> {
  const { error } = await supabase.from('pos_stock').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deletePosStockItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const chunkSize = 500
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize)
    const { error } = await supabase.from('pos_stock').delete().in('id', chunk)
    if (error) throw new Error(error.message)
  }
}
