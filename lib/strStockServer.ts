import { getSupabaseAdmin } from '@/lib/supabase-server'
import { normalizeBrandKey } from '@/lib/shopifyBrandMatch'
import { normalizeStrStockSku, type StrStockItem, type StrStockInput } from '@/lib/strStock'
import { attachPosBrandsToStrRows } from '@/lib/strStockBrand'

const STR_STOCK_SELECT =
  'id, sku, barcode, received_quantity, shopify_quantity, shopify_admin_url, shopify_status, shopify_checked_at, created_at, updated_at'

export const DEFAULT_STR_STOCK_LIST_PAGE_SIZE = 50
export const MAX_STR_STOCK_LIST_PAGE_SIZE = 50
export const STR_STOCK_SEARCH_DEBOUNCE_MS = 500

export type StrStockShopifyStatusFilter =
  | 'all'
  | 'on_shopify'
  | 'not_on_shopify'
  | 'no_sku'
  | 'unchecked'
  | 'draft_on_shopify'
  | 'archived_on_shopify'
  | 'brand_mismatch'

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
}

function parseNonNegInt(value: unknown, fallback = 0): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return fallback
  return Math.trunc(n)
}

export function rowToStrStockItem(row: Record<string, unknown>): StrStockItem {
  return {
    id: String(row.id ?? ''),
    sku: parseOptionalText(row.sku),
    barcode: parseOptionalText(row.barcode),
    brand: parseOptionalText(row.brand),
    received_quantity: parseNonNegInt(row.received_quantity, 0),
    shopify_quantity:
      row.shopify_quantity === null || row.shopify_quantity === undefined || row.shopify_quantity === ''
        ? null
        : Number(row.shopify_quantity),
    shopify_admin_url:
      row.shopify_admin_url === null || row.shopify_admin_url === undefined || row.shopify_admin_url === ''
        ? null
        : String(row.shopify_admin_url),
    shopify_status:
      row.shopify_status === null || row.shopify_status === undefined || row.shopify_status === ''
        ? null
        : String(row.shopify_status),
    shopify_checked_at:
      row.shopify_checked_at === null || row.shopify_checked_at === undefined || row.shopify_checked_at === ''
        ? null
        : String(row.shopify_checked_at),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

export function buildStrStockPayload(input: StrStockInput): {
  sku: string
  barcode: string
  received_quantity: number
} {
  const sku = parseOptionalText(input.sku)
  if (!sku) throw new Error('SKU is required.')
  return {
    sku,
    barcode: parseOptionalText(input.barcode),
    received_quantity: parseNonNegInt(input.received_quantity, 0),
  }
}

function escapeIlike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

type StrStockListQueryBuilder = {
  or: (filters: string) => StrStockListQueryBuilder
  is: (column: string, value: null) => StrStockListQueryBuilder
  eq: (column: string, value: string) => StrStockListQueryBuilder
  order: (column: string, options?: { ascending?: boolean }) => StrStockListQueryBuilder
  range: (
    from: number,
    to: number
  ) => PromiseLike<{
    data: Record<string, unknown>[] | null
    error: { message: string } | null
    count: number | null
  }>
}

const STR_STOCK_ID_BATCH_SIZE = 1000

function applyStrStockListFilters(
  query: StrStockListQueryBuilder,
  search: string,
  shopifyStatus: StrStockShopifyStatusFilter
): StrStockListQueryBuilder {
  let q = query
  if (search) {
    const pattern = `%${escapeIlike(search)}%`
    q = q.or(`sku.ilike.${pattern},barcode.ilike.${pattern}`)
  }
  if (shopifyStatus === 'unchecked') {
    q = q.is('shopify_status', null)
  } else if (shopifyStatus !== 'all') {
    q = q.eq('shopify_status', shopifyStatus)
  }
  return q
}

export type StrStockListResult = {
  rows: StrStockItem[]
  totalCount: number
  page: number
  pageSize: number
}

function strStockBrandMatches(rowBrand: string, filterBrand: string): boolean {
  const wanted = String(filterBrand ?? '').trim()
  if (!wanted) return true
  if (wanted === '__empty__') return !String(rowBrand ?? '').trim()
  return normalizeBrandKey(rowBrand) === normalizeBrandKey(wanted)
}

async function fetchStrStockRowsMatchingServer(params: {
  search: string
  shopifyStatus: StrStockShopifyStatusFilter
}): Promise<StrStockItem[]> {
  const admin = getSupabaseAdmin()
  const rows: StrStockItem[] = []
  let from = 0

  while (true) {
    let q = admin
      .from('str_stock')
      .select(STR_STOCK_SELECT)
      .order('updated_at', { ascending: false })
      .order('id', { ascending: false }) as unknown as StrStockListQueryBuilder
    q = applyStrStockListFilters(q, params.search, params.shopifyStatus)
    const { data, error } = await q.range(from, from + STR_STOCK_ID_BATCH_SIZE - 1)
    if (error) throw new Error(error.message)
    const batch = (data ?? []).map((row) => rowToStrStockItem(row))
    rows.push(...batch)
    if (batch.length < STR_STOCK_ID_BATCH_SIZE) break
    from += STR_STOCK_ID_BATCH_SIZE
  }

  return attachPosBrandsToStrRows(rows)
}

export async function queryStrStockListServer(params: {
  page: number
  pageSize?: number
  search?: string
  shopifyStatus?: StrStockShopifyStatusFilter
  brand?: string
}): Promise<StrStockListResult> {
  const page = Math.max(1, params.page || 1)
  const pageSize = Math.min(
    MAX_STR_STOCK_LIST_PAGE_SIZE,
    Math.max(1, params.pageSize ?? DEFAULT_STR_STOCK_LIST_PAGE_SIZE)
  )
  const search = String(params.search ?? '').trim()
  const shopifyStatus = params.shopifyStatus ?? 'all'
  const brand = String(params.brand ?? '').trim()

  if (brand) {
    const matched = (await fetchStrStockRowsMatchingServer({ search, shopifyStatus })).filter((row) =>
      strStockBrandMatches(row.brand, brand)
    )
    const from = (page - 1) * pageSize
    return {
      rows: matched.slice(from, from + pageSize),
      totalCount: matched.length,
      page,
      pageSize,
    }
  }

  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  const admin = getSupabaseAdmin()
  let q = admin
    .from('str_stock')
    .select(STR_STOCK_SELECT, { count: 'exact' })
    .order('updated_at', { ascending: false })
    .order('id', { ascending: false }) as unknown as StrStockListQueryBuilder

  q = applyStrStockListFilters(q, search, shopifyStatus)

  const { data, error, count } = await q.range(from, to)
  if (error) throw new Error(error.message)

  const rows = await attachPosBrandsToStrRows((data ?? []).map((row) => rowToStrStockItem(row)))

  return {
    rows,
    totalCount: typeof count === 'number' ? count : rows.length,
    page,
    pageSize,
  }
}

/** All matching ids for bulk delete (pages through the filtered set). */
export async function queryStrStockMatchingIdsServer(params: {
  search?: string
  shopifyStatus?: StrStockShopifyStatusFilter
  brand?: string
}): Promise<string[]> {
  const search = String(params.search ?? '').trim()
  const shopifyStatus = params.shopifyStatus ?? 'all'
  const brand = String(params.brand ?? '').trim()

  if (brand) {
    const matched = (await fetchStrStockRowsMatchingServer({ search, shopifyStatus })).filter((row) =>
      strStockBrandMatches(row.brand, brand)
    )
    return matched.map((row) => row.id).filter(Boolean)
  }

  const admin = getSupabaseAdmin()
  const ids: string[] = []
  let from = 0

  while (true) {
    let q = admin
      .from('str_stock')
      .select('id')
      .order('id', { ascending: true }) as unknown as StrStockListQueryBuilder
    q = applyStrStockListFilters(q, search, shopifyStatus)
    const { data, error } = await q.range(from, from + STR_STOCK_ID_BATCH_SIZE - 1)
    if (error) throw new Error(error.message)
    const batch = (data ?? []) as Array<{ id?: string }>
    for (const row of batch) {
      if (row.id) ids.push(String(row.id))
    }
    if (batch.length < STR_STOCK_ID_BATCH_SIZE) break
    from += STR_STOCK_ID_BATCH_SIZE
  }

  return ids
}

export async function createStrStockServer(input: StrStockInput): Promise<StrStockItem> {
  const payload = buildStrStockPayload(input)
  const admin = getSupabaseAdmin()
  const { data, error } = await admin.from('str_stock').insert(payload).select(STR_STOCK_SELECT).single()
  if (error) throw new Error(error.message)
  const [item] = await attachPosBrandsToStrRows([rowToStrStockItem(data as Record<string, unknown>)])
  return item
}

export async function updateStrStockServer(id: string, input: StrStockInput): Promise<StrStockItem> {
  const payload = buildStrStockPayload(input)
  const admin = getSupabaseAdmin()
  const { data, error } = await admin
    .from('str_stock')
    .update(payload)
    .eq('id', id)
    .select(STR_STOCK_SELECT)
    .single()
  if (error) throw new Error(error.message)
  const [item] = await attachPosBrandsToStrRows([rowToStrStockItem(data as Record<string, unknown>)])
  return item
}

export async function deleteStrStockServer(id: string): Promise<void> {
  const admin = getSupabaseAdmin()
  const { error } = await admin.from('str_stock').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteStrStockItemsServer(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0
  const admin = getSupabaseAdmin()
  const chunkSize = 500
  let deleted = 0
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize)
    const { error } = await admin.from('str_stock').delete().in('id', chunk)
    if (error) throw new Error(error.message)
    deleted += chunk.length
  }
  return deleted
}

export async function fetchStrStockSkuIndexServer(): Promise<Array<{ id: string; sku: string }>> {
  const admin = getSupabaseAdmin()
  const all: Array<{ id: string; sku: string }> = []
  let from = 0
  const pageSize = 1000
  while (true) {
    const { data, error } = await admin
      .from('str_stock')
      .select('id, sku')
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1)
    if (error) throw new Error(error.message)
    const batch = (data ?? []) as Array<{ id: string; sku: string }>
    all.push(...batch)
    if (batch.length < pageSize) break
    from += pageSize
  }
  return all
}

export async function importStrStockRowsServer(
  rows: StrStockInput[]
): Promise<{ inserted: number; updated: number; skipped: number; errors: string[] }> {
  const errors: string[] = []
  const built: Array<{ sku: string; barcode: string; received_quantity: number }> = []

  rows.forEach((row, index) => {
    try {
      built.push(buildStrStockPayload(row))
    } catch (err) {
      errors.push(`Row ${index + 2}: ${err instanceof Error ? err.message : 'Invalid row.'}`)
    }
  })

  if (built.length === 0) {
    return { inserted: 0, updated: 0, skipped: 0, errors }
  }

  // Same SKU more than once → last row wins.
  const bySku = new Map<string, (typeof built)[number]>()
  for (const row of built) {
    bySku.set(normalizeStrStockSku(row.sku), row)
  }
  const unique = [...bySku.values()]

  const existing = await fetchStrStockSkuIndexServer()
  const skuToId = new Map<string, string>()
  for (const row of existing) {
    const key = normalizeStrStockSku(row.sku)
    if (!key) continue
    skuToId.set(key, row.id)
  }

  const inserts: typeof unique = []
  const updates: Array<{ id: string } & (typeof unique)[number]> = []
  for (const row of unique) {
    const key = normalizeStrStockSku(row.sku)
    const id = skuToId.get(key)
    if (id) updates.push({ id, ...row })
    else inserts.push(row)
  }

  const admin = getSupabaseAdmin()
  let inserted = 0
  let updated = 0
  const chunkSize = 500

  for (let i = 0; i < inserts.length; i += chunkSize) {
    const chunk = inserts.slice(i, i + chunkSize)
    const { error } = await admin.from('str_stock').insert(chunk)
    if (error) throw new Error(error.message)
    inserted += chunk.length
  }

  for (let i = 0; i < updates.length; i += chunkSize) {
    const chunk = updates.slice(i, i + chunkSize)
    const results = await Promise.all(
      chunk.map((row) =>
        admin
          .from('str_stock')
          .update({
            sku: row.sku,
            barcode: row.barcode,
            received_quantity: row.received_quantity,
          })
          .eq('id', row.id)
      )
    )
    const failed = results.find((r) => r.error)
    if (failed?.error) throw new Error(failed.error.message)
    updated += chunk.length
  }

  return { inserted, updated, skipped: 0, errors }
}

export type StrStockShopifyStatusRow = {
  id: string
  shopify_status: string
  shopify_quantity: number | null
  shopify_admin_url: string | null
  shopify_checked_at: string
}

export async function applyStrStockShopifyStatuses(updates: StrStockShopifyStatusRow[]): Promise<void> {
  if (updates.length === 0) return
  const admin = getSupabaseAdmin()
  const chunkSize = 100
  for (let i = 0; i < updates.length; i += chunkSize) {
    const chunk = updates.slice(i, i + chunkSize)
    const results = await Promise.all(
      chunk.map((row) =>
        admin
          .from('str_stock')
          .update({
            shopify_status: row.shopify_status,
            shopify_quantity: row.shopify_quantity,
            shopify_admin_url: row.shopify_admin_url,
            shopify_checked_at: row.shopify_checked_at,
          })
          .eq('id', row.id)
      )
    )
    const failed = results.find((r) => r.error)
    if (failed?.error) throw new Error(failed.error.message)
  }
}
