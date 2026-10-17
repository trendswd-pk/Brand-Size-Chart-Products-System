import { getSupabaseAdmin } from '@/lib/supabase-server'
import type { PosStockItem } from '@/lib/posStock'

const POS_STOCK_SELECT =
  'id, name, sku, barcode, category, product_type, size, color, stuff, quantity, base_price, discount_percent, sale_price, shopify_status, shopify_quantity, shopify_available_quantity, shopify_committed_quantity, shopify_checked_at, created_at, updated_at'

const FETCH_PAGE_SIZE = 1000

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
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
    shopify_status:
      row.shopify_status === null || row.shopify_status === undefined || row.shopify_status === ''
        ? null
        : String(row.shopify_status),
    shopify_quantity:
      row.shopify_quantity === null || row.shopify_quantity === undefined || row.shopify_quantity === ''
        ? null
        : Number(row.shopify_quantity),
    shopify_available_quantity:
      row.shopify_available_quantity === null ||
      row.shopify_available_quantity === undefined ||
      row.shopify_available_quantity === ''
        ? null
        : Number(row.shopify_available_quantity),
    shopify_committed_quantity:
      row.shopify_committed_quantity === null ||
      row.shopify_committed_quantity === undefined ||
      row.shopify_committed_quantity === ''
        ? null
        : Number(row.shopify_committed_quantity),
    shopify_checked_at:
      row.shopify_checked_at === null || row.shopify_checked_at === undefined || row.shopify_checked_at === ''
        ? null
        : String(row.shopify_checked_at),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

export async function fetchAllPosStockServer(): Promise<PosStockItem[]> {
  const admin = getSupabaseAdmin()
  const { count, error: countError } = await admin.from('pos_stock').select('id', { count: 'exact', head: true })
  if (countError) throw new Error(countError.message)

  const total = count ?? 0
  if (total === 0) return []

  const pageCount = Math.ceil(total / FETCH_PAGE_SIZE)
  const pageRequests = Array.from({ length: pageCount }, (_, page) => {
    const from = page * FETCH_PAGE_SIZE
    return admin
      .from('pos_stock')
      .select(POS_STOCK_SELECT)
      .order('name', { ascending: true })
      .order('sku', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)
  })

  const pages = await Promise.all(pageRequests)
  for (const page of pages) {
    if (page.error) throw new Error(page.error.message)
  }

  return pages.flatMap((page) => (page.data ?? []).map((row) => rowToPosStockItem(row as Record<string, unknown>)))
}

/**
 * Unique POS Stock Name values matching a search query (server-side, light select).
 * Used by product Item Code typeahead so the full stock table is never loaded in the browser.
 */
export async function searchUniquePosStockNamesServer(
  query: string,
  limit = 40
): Promise<string[]> {
  const q = String(query ?? '').trim()
  if (!q) return []

  const safeLimit = Math.min(Math.max(Math.trunc(limit) || 40, 1), 80)
  // Over-fetch rows so uniqueness still yields enough options.
  const fetchLimit = Math.min(safeLimit * 10, 400)
  const escaped = q.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')

  const admin = getSupabaseAdmin()
  const { data, error } = await admin
    .from('pos_stock')
    .select('name')
    .ilike('name', `%${escaped}%`)
    .order('name', { ascending: true })
    .limit(fetchLimit)

  if (error) throw new Error(error.message)

  const seen = new Set<string>()
  const out: string[] = []
  for (const row of data ?? []) {
    const name = parseOptionalText(row.name)
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(name)
    if (out.length >= safeLimit) break
  }
  return out
}

export type PosStockShopifyStatusRow = {
  id: string
  shopify_status: string
  shopify_quantity: number | null
  shopify_available_quantity: number | null
  shopify_committed_quantity: number | null
  shopify_checked_at: string
}

export async function applyPosStockShopifyStatuses(updates: PosStockShopifyStatusRow[]): Promise<void> {
  if (updates.length === 0) return
  const admin = getSupabaseAdmin()
  const chunkSize = 100

  for (let i = 0; i < updates.length; i += chunkSize) {
    const chunk = updates.slice(i, i + chunkSize)
    const results = await Promise.all(
      chunk.map((row) =>
        admin
          .from('pos_stock')
          .update({
            shopify_status: row.shopify_status,
            shopify_quantity: row.shopify_quantity,
            shopify_available_quantity: row.shopify_available_quantity,
            shopify_committed_quantity: row.shopify_committed_quantity,
            shopify_checked_at: row.shopify_checked_at,
          })
          .eq('id', row.id)
      )
    )
    const failed = results.find((result) => result.error)
    if (failed?.error) throw new Error(failed.error.message)
  }
}
