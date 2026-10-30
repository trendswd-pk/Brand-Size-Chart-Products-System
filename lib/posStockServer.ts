import { getSupabaseAdmin } from '@/lib/supabase-server'
import type { PosStockItem } from '@/lib/posStock'

const POS_STOCK_SELECT =
  'id, name, sku, barcode, category, product_type, size, color, stuff, quantity, base_price, discount_percent, sale_price, shopify_status, shopify_quantity, shopify_available_quantity, shopify_committed_quantity, shopify_checked_at, created_at, updated_at'

/**
 * PostgREST / Supabase default max rows per request is 1000.
 * Requesting larger ranges silently truncates — page size must stay ≤ 1000.
 */
const FETCH_PAGE_SIZE = 1000
const SKU_INDEX_PAGE_SIZE = 1000
/** How many pages to fetch in parallel when loading the full catalog. */
const FETCH_PARALLEL_PAGES = 8

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
}

function comparePosStockItems(a: PosStockItem, b: PosStockItem): number {
  const nameCmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  if (nameCmp !== 0) return nameCmp
  return a.sku.localeCompare(b.sku, undefined, { sensitivity: 'base' })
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
  const all: PosStockItem[] = []

  // Page by stable id so every row is returned (name/sku order can skip/dupe on ties).
  // Fetch in parallel waves to keep large catalogs (45k+) reasonably fast.
  for (let startPage = 0; startPage < pageCount; startPage += FETCH_PARALLEL_PAGES) {
    const waveEnd = Math.min(startPage + FETCH_PARALLEL_PAGES, pageCount)
    const pageRequests = []
    for (let page = startPage; page < waveEnd; page += 1) {
      const from = page * FETCH_PAGE_SIZE
      pageRequests.push(
        admin
          .from('pos_stock')
          .select(POS_STOCK_SELECT)
          .order('id', { ascending: true })
          .range(from, from + FETCH_PAGE_SIZE - 1)
      )
    }

    const pages = await Promise.all(pageRequests)
    for (const page of pages) {
      if (page.error) throw new Error(page.error.message)
      const rows = page.data ?? []
      if (rows.length === 0) continue
      for (const row of rows) {
        all.push(rowToPosStockItem(row as Record<string, unknown>))
      }
    }
  }

  all.sort(comparePosStockItems)
  return all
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

export type PosStockSkuIndexRow = {
  id: string
  sku: string
}

/** Light id+sku scan for import matching (avoids loading full stock rows). */
export async function fetchPosStockSkuIndexServer(): Promise<PosStockSkuIndexRow[]> {
  const admin = getSupabaseAdmin()
  const { count, error: countError } = await admin.from('pos_stock').select('id', { count: 'exact', head: true })
  if (countError) throw new Error(countError.message)

  const total = count ?? 0
  if (total === 0) return []

  const pageCount = Math.ceil(total / SKU_INDEX_PAGE_SIZE)
  const all: PosStockSkuIndexRow[] = []

  for (let startPage = 0; startPage < pageCount; startPage += FETCH_PARALLEL_PAGES) {
    const waveEnd = Math.min(startPage + FETCH_PARALLEL_PAGES, pageCount)
    const pageRequests = []
    for (let page = startPage; page < waveEnd; page += 1) {
      const from = page * SKU_INDEX_PAGE_SIZE
      pageRequests.push(
        admin
          .from('pos_stock')
          .select('id, sku')
          .order('id', { ascending: true })
          .range(from, from + SKU_INDEX_PAGE_SIZE - 1)
      )
    }

    const pages = await Promise.all(pageRequests)
    for (const page of pages) {
      if (page.error) throw new Error(page.error.message)
      for (const row of page.data ?? []) {
        all.push({
          id: String(row.id ?? ''),
          sku: parseOptionalText(row.sku),
        })
      }
    }
  }

  return all
}

export type PosStockWritePayload = {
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
}

export type PosStockBulkWriteResult = {
  inserted: number
  updated: number
}

const IMPORT_INSERT_CHUNK = 500
const IMPORT_UPDATE_CHUNK = 500
const IMPORT_UPDATE_FALLBACK_CONCURRENCY = 100

async function bulkUpdatePosStockRows(
  updates: Array<{ id: string } & PosStockWritePayload>
): Promise<number> {
  if (updates.length === 0) return 0
  const admin = getSupabaseAdmin()
  let updated = 0

  for (let i = 0; i < updates.length; i += IMPORT_UPDATE_CHUNK) {
    const chunk = updates.slice(i, i + IMPORT_UPDATE_CHUNK)
    const { data, error } = await admin.rpc('bulk_update_pos_stock', {
      rows: chunk.map((row) => ({
        id: row.id,
        name: row.name,
        sku: row.sku,
        barcode: row.barcode,
        category: row.category,
        product_type: row.product_type,
        size: row.size,
        color: row.color,
        stuff: row.stuff,
        quantity: row.quantity,
        base_price: row.base_price,
        discount_percent: row.discount_percent,
        sale_price: row.sale_price,
      })),
    })

    if (!error) {
      updated += typeof data === 'number' ? data : chunk.length
      continue
    }

    // Fallback when RPC is not installed yet: parallel single-row updates.
    for (let j = 0; j < chunk.length; j += IMPORT_UPDATE_FALLBACK_CONCURRENCY) {
      const batch = chunk.slice(j, j + IMPORT_UPDATE_FALLBACK_CONCURRENCY)
      const results = await Promise.all(
        batch.map((row) => {
          const { id, ...payload } = row
          return admin.from('pos_stock').update(payload).eq('id', id)
        })
      )
      const failed = results.find((result) => result.error)
      if (failed?.error) throw new Error(failed.error.message)
      updated += batch.length
    }
  }

  return updated
}

/** Server-side bulk insert + update for POS Stock CSV import. */
export async function bulkWritePosStockServer(input: {
  inserts?: PosStockWritePayload[]
  updates?: Array<{ id: string } & PosStockWritePayload>
}): Promise<PosStockBulkWriteResult> {
  const inserts = Array.isArray(input.inserts) ? input.inserts : []
  const updates = Array.isArray(input.updates) ? input.updates : []
  if (inserts.length === 0 && updates.length === 0) return { inserted: 0, updated: 0 }

  const admin = getSupabaseAdmin()
  let inserted = 0

  for (let i = 0; i < inserts.length; i += IMPORT_INSERT_CHUNK) {
    const chunk = inserts.slice(i, i + IMPORT_INSERT_CHUNK)
    const { error } = await admin.from('pos_stock').insert(chunk)
    if (error) throw new Error(error.message)
    inserted += chunk.length
  }

  const updated = await bulkUpdatePosStockRows(updates)
  return { inserted, updated }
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
