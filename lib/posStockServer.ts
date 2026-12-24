import { getSupabaseAdmin } from '@/lib/supabase-server'
import type { PosStockItem } from '@/lib/posStock'

const POS_STOCK_SELECT =
  'id, name, sku, barcode, brand, category, product_type, size, color, stuff, quantity, base_price, discount_percent, sale_price, shopify_status, shopify_quantity, shopify_available_quantity, shopify_committed_quantity, shopify_checked_at, created_at, updated_at'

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

function rowToPosStockItem(row: Record<string, unknown>): PosStockItem {
  const base = row.base_price
  const discount = row.discount_percent
  const sale = row.sale_price
  return {
    id: String(row.id ?? ''),
    name: parseOptionalText(row.name),
    sku: parseOptionalText(row.sku),
    barcode: parseOptionalText(row.barcode),
    brand: parseOptionalText(row.brand),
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

export type PosStockPageResult = {
  items: PosStockItem[]
  total: number
  offset: number
  limit: number
}

/** Courier-style list caps — UI never loads the full catalog into the browser. */
export const DEFAULT_POS_STOCK_LIST_PAGE_SIZE = 50
export const MAX_POS_STOCK_LIST_PAGE_SIZE = 50
export const MAX_POS_STOCK_BATCH_PAGE_SIZE = 1000
export const POS_STOCK_SEARCH_DEBOUNCE_MS = 500

export type PosStockShopifyStatusFilter = 'all' | 'on_shopify' | 'not_on_shopify' | 'brand_mismatch' | 'no_sku' | 'unchecked'

export type PosStockListFiltersInput = {
  shopifyStatus?: PosStockShopifyStatusFilter
  hideZeroQuantity?: boolean
  hideZeroShopifyOnHand?: boolean
  hideZeroShopifyAvailable?: boolean
  hideZeroShopifyCommitted?: boolean
  hideZeroNetQty?: boolean
  /** Unique names with quantity available and no SKU listed on a website. */
  notListedOnAnyWebsite?: boolean
  /** Exact Stuff match. Use `__empty__` for blank Stuff. */
  stuff?: string
  /** Exact Category match. Use `__empty__` for blank Category. */
  category?: string
  /** Exact Brand match. Use `__empty__` for blank Brand. */
  brand?: string
  /** Internal: restrict to these exact POS names after resolving notListedOnAnyWebsite. */
  nameIn?: string[]
}

export type PosStockListSortInput = {
  key: string
  direction: 'asc' | 'desc'
} | null

export type PosStockListQuery = {
  page: number
  pageSize?: number
  /** Allow up to {@link MAX_POS_STOCK_BATCH_PAGE_SIZE} for export / id collection. */
  allowLargePageSize?: boolean
  search?: string
  filters?: PosStockListFiltersInput
  columnFilters?: Record<string, string>
  sort?: PosStockListSortInput
  countMode?: 'exact' | 'estimated' | 'planned' | 'none'
  /** When true, only `id` (+sku for matching) is selected — for bulk id collection. */
  idsOnly?: boolean
}

export type PosStockListResult = {
  rows: PosStockItem[]
  totalCount: number
  page: number
  pageSize: number
}

const POS_STOCK_SEARCH_COLUMNS = [
  'name',
  'sku',
  'barcode',
  'brand',
  'category',
  'product_type',
  'size',
  'color',
  'stuff',
] as const

const POS_STOCK_DB_COLUMN_BY_KEY: Record<string, string> = {
  name: 'name',
  sku: 'sku',
  barcode: 'barcode',
  brand: 'brand',
  category: 'category',
  product_type: 'product_type',
  size: 'size',
  color: 'color',
  stuff: 'stuff',
  quantity: 'quantity',
  shopify_qnt: 'shopify_quantity',
  shopify_available: 'shopify_available_quantity',
  shopify_committed: 'shopify_committed_quantity',
  base_price: 'base_price',
  discount_percent: 'discount_percent',
  sale_price: 'sale_price',
  shopify: 'shopify_status',
}

const POS_STOCK_NUMERIC_DB_COLUMNS = new Set([
  'quantity',
  'shopify_quantity',
  'shopify_available_quantity',
  'shopify_committed_quantity',
  'base_price',
  'discount_percent',
  'sale_price',
])

export function sanitizePosStockSearchTerm(raw: string): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[%,()]/g, '')
    .replace(/_/g, '')
    .slice(0, 120)
}

function escapeIlike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

/** Minimal PostgREST builder surface used by list filter/order helpers. */
type PosStockListQueryBuilder = {
  or: (filters: string) => PosStockListQueryBuilder
  is: (column: string, value: null) => PosStockListQueryBuilder
  eq: (column: string, value: string | number) => PosStockListQueryBuilder
  in: (column: string, values: string[]) => PosStockListQueryBuilder
  gt: (column: string, value: number) => PosStockListQueryBuilder
  not: (column: string, operator: string, value: unknown) => PosStockListQueryBuilder
  neq: (column: string, value: number) => PosStockListQueryBuilder
  ilike: (column: string, pattern: string) => PosStockListQueryBuilder
  order: (
    column: string,
    options?: { ascending?: boolean; nullsFirst?: boolean }
  ) => PosStockListQueryBuilder
  range: (from: number, to: number) => PromiseLike<{
    data: Record<string, unknown>[] | null
    error: { message: string } | null
    count: number | null
  }>
}

function applyExactPosStockTextFilter(
  query: PosStockListQueryBuilder,
  column: 'stuff' | 'category' | 'brand',
  raw: string | undefined
): PosStockListQueryBuilder {
  const value = String(raw ?? '').trim()
  if (!value) return query
  if (value === '__empty__') return query.or(`${column}.is.null,${column}.eq.`)
  return query.eq(column, value)
}

function applyPosStockListFilters(
  query: PosStockListQueryBuilder,
  params: {
    search: string
    filters: PosStockListFiltersInput
    columnFilters: Record<string, string>
  }
): PosStockListQueryBuilder {
  let q = query
  const needle = sanitizePosStockSearchTerm(params.search)
  if (needle.length > 0) {
    const pattern = `%${escapeIlike(needle)}%`
    const orClause = POS_STOCK_SEARCH_COLUMNS.map((col) => `${col}.ilike.${pattern}`).join(',')
    q = q.or(orClause)
  }

  const f = params.filters
  const shopifyStatus = f.shopifyStatus ?? 'all'
  if (shopifyStatus === 'unchecked') {
    q = q.is('shopify_status', null)
  } else if (shopifyStatus !== 'all') {
    q = q.eq('shopify_status', shopifyStatus)
  }

  if (f.nameIn) {
    q = q.in('name', f.nameIn)
  }
  q = applyExactPosStockTextFilter(q, 'stuff', f.stuff)
  q = applyExactPosStockTextFilter(q, 'category', f.category)
  q = applyExactPosStockTextFilter(q, 'brand', f.brand)
  if (f.hideZeroQuantity) q = q.gt('quantity', 0)
  if (f.hideZeroShopifyOnHand) q = q.gt('shopify_quantity', 0)
  if (f.hideZeroShopifyAvailable) q = q.gt('shopify_available_quantity', 0)
  if (f.hideZeroShopifyCommitted) q = q.gt('shopify_committed_quantity', 0)
  // Requires generated column `net_qty` (see database/migrations/2026-10-30-pos-stock-net-qty.sql).
  if (f.hideZeroNetQty) {
    q = q.not('net_qty', 'is', null).neq('net_qty', 0)
  }

  for (const [key, raw] of Object.entries(params.columnFilters)) {
    const value = String(raw ?? '').trim()
    if (!value) continue
    if (key === 'net_qty') {
      const n = Number(value.replace(/,/g, ''))
      if (Number.isFinite(n)) q = q.eq('net_qty', Math.trunc(n))
      continue
    }
    const dbCol = POS_STOCK_DB_COLUMN_BY_KEY[key]
    if (!dbCol) continue
    if (POS_STOCK_NUMERIC_DB_COLUMNS.has(dbCol)) {
      const n = Number(value.replace(/,/g, ''))
      if (Number.isFinite(n)) q = q.eq(dbCol, n)
      continue
    }
    q = q.ilike(dbCol, `%${escapeIlike(value)}%`)
  }

  return q
}

function applyPosStockListOrder(
  query: PosStockListQueryBuilder,
  sort: PosStockListSortInput
): PosStockListQueryBuilder {
  if (sort?.key) {
    if (sort.key === 'net_qty') {
      return query.order('net_qty', { ascending: sort.direction === 'asc', nullsFirst: false }).order('id', {
        ascending: true,
      })
    }
    const dbCol = POS_STOCK_DB_COLUMN_BY_KEY[sort.key]
    if (dbCol) {
      return query.order(dbCol, { ascending: sort.direction === 'asc' }).order('id', { ascending: true })
    }
  }
  return query
    .order('name', { ascending: true })
    .order('sku', { ascending: true })
    .order('id', { ascending: true })
}

function usesPosStockNetQtyColumn(params: PosStockListQuery): boolean {
  if (params.filters?.hideZeroNetQty) return true
  if (params.sort?.key === 'net_qty') return true
  const netFilter = String(params.columnFilters?.net_qty ?? '').trim()
  return Boolean(netFilter)
}

const POS_STOCK_LISTED_STATUSES = new Set([
  'on_shopify',
  'draft_on_shopify',
  'archived_on_shopify',
  'brand_mismatch',
])

const NOT_LISTED_NAMES_CACHE_MS = 15_000
let notListedNamesCache: { names: string[]; at: number } | null = null

async function fetchPosStockNamesNotListedWithQuantity(): Promise<string[]> {
  const now = Date.now()
  if (notListedNamesCache && now - notListedNamesCache.at < NOT_LISTED_NAMES_CACHE_MS) {
    return notListedNamesCache.names
  }

  const admin = getSupabaseAdmin()
  const { count, error: countError } = await admin.from('pos_stock').select('id', { count: 'exact', head: true })
  if (countError) throw new Error(countError.message)
  const total = count ?? 0
  const pageCount = Math.ceil(total / FETCH_PAGE_SIZE) || 0
  const pages = await Promise.all(
    Array.from({ length: pageCount }, async (_, page) => {
      const from = page * FETCH_PAGE_SIZE
      const { data, error } = await admin
        .from('pos_stock')
        .select('name, quantity, shopify_status')
        .range(from, from + FETCH_PAGE_SIZE - 1)
      if (error) throw new Error(error.message)
      return (data ?? []) as Array<{ name?: unknown; quantity?: unknown; shopify_status?: unknown }>
    })
  )

  const nameMap = new Map<string, { quantity: number; listed: boolean; unchecked: boolean; names: Set<string> }>()
  for (const row of pages.flat()) {
    const name = parseOptionalText(row.name)
    if (!name) continue
    const key = name.toLowerCase()
    const rec = nameMap.get(key) ?? { quantity: 0, listed: false, unchecked: false, names: new Set<string>() }
    rec.quantity += Number.isFinite(Number(row.quantity)) ? Math.trunc(Number(row.quantity)) : 0
    rec.names.add(name)
    const status = parseOptionalText(row.shopify_status)
    if (!status) rec.unchecked = true
    else if (POS_STOCK_LISTED_STATUSES.has(status)) rec.listed = true
    nameMap.set(key, rec)
  }

  const names: string[] = []
  for (const rec of nameMap.values()) {
    if (rec.quantity > 0 && !rec.listed && !rec.unchecked) {
      names.push(...rec.names)
    }
  }
  notListedNamesCache = { names, at: now }
  return names
}

async function executePosStockListQuery(params: PosStockListQuery): Promise<PosStockListResult> {
  const admin = getSupabaseAdmin()
  const page = Math.max(1, Math.trunc(params.page) || 1)
  const pageCap = params.allowLargePageSize ? MAX_POS_STOCK_BATCH_PAGE_SIZE : MAX_POS_STOCK_LIST_PAGE_SIZE
  const pageSize = Math.min(
    Math.max(1, Math.trunc(params.pageSize ?? DEFAULT_POS_STOCK_LIST_PAGE_SIZE) || DEFAULT_POS_STOCK_LIST_PAGE_SIZE),
    pageCap
  )
  const rangeFrom = (page - 1) * pageSize
  const rangeTo = page * pageSize - 1
  const countMode = params.countMode ?? 'exact'
  // Keep select string literal for Supabase typings; ids-only callers ignore extra fields.
  const selectCols = params.idsOnly ? 'id, sku, name' : POS_STOCK_SELECT
  let filters = params.filters ?? {}
  if (filters.notListedOnAnyWebsite) {
    const names = await fetchPosStockNamesNotListedWithQuantity()
    if (names.length === 0) {
      return { rows: [], totalCount: 0, page, pageSize }
    }
    filters = { ...filters, nameIn: names }
  }

  const baseQuery =
    countMode === 'none'
      ? admin.from('pos_stock').select(selectCols)
      : admin.from('pos_stock').select(selectCols, { count: countMode })

  let query = applyPosStockListFilters(baseQuery as unknown as PosStockListQueryBuilder, {
    search: params.search ?? '',
    filters,
    columnFilters: params.columnFilters ?? {},
  })
  query = applyPosStockListOrder(query, params.sort ?? null)

  const { data, error, count } = await query.range(rangeFrom, rangeTo)
  if (error) throw new Error(error.message)

  const rows = (data ?? []).map((row) => rowToPosStockItem(row))
  return {
    rows,
    totalCount: countMode === 'none' ? rows.length : count ?? 0,
    page,
    pageSize,
  }
}

/**
 * Courier-style server page: only the current slice is loaded (default 50 rows).
 * Search / filters / sort run in PostgREST so 100k+ catalogs stay fast.
 */
export async function queryPosStockListServer(params: PosStockListQuery): Promise<PosStockListResult> {
  try {
    return await executePosStockListQuery(params)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    // net_qty generated column is optional until migration is applied.
    if (usesPosStockNetQtyColumn(params) && /net_qty/i.test(message)) {
      return executePosStockListQuery({
        ...params,
        filters: { ...(params.filters ?? {}), hideZeroNetQty: false },
        columnFilters: { ...(params.columnFilters ?? {}), net_qty: '' },
        sort: params.sort?.key === 'net_qty' ? null : params.sort,
      })
    }
    throw err
  }
}

/** Collect all matching ids for bulk actions (pages of 1000). */
export async function queryPosStockMatchingIdsServer(
  params: Omit<PosStockListQuery, 'page' | 'pageSize' | 'allowLargePageSize' | 'idsOnly'>
): Promise<string[]> {
  const ids: string[] = []
  let page = 1
  for (;;) {
    const result = await queryPosStockListServer({
      ...params,
      page,
      pageSize: MAX_POS_STOCK_BATCH_PAGE_SIZE,
      allowLargePageSize: true,
      idsOnly: true,
      countMode: 'none',
    })
    for (const row of result.rows) {
      if (row.id) ids.push(row.id)
    }
    if (result.rows.length < MAX_POS_STOCK_BATCH_PAGE_SIZE) break
    page += 1
  }
  return ids
}

/** Collect all matching rows for CSV export (pages of 1000). */
export async function queryPosStockMatchingRowsServer(
  params: Omit<PosStockListQuery, 'page' | 'pageSize' | 'allowLargePageSize' | 'idsOnly'>
): Promise<PosStockItem[]> {
  const all: PosStockItem[] = []
  let page = 1
  for (;;) {
    const result = await queryPosStockListServer({
      ...params,
      page,
      pageSize: MAX_POS_STOCK_BATCH_PAGE_SIZE,
      allowLargePageSize: true,
      countMode: 'none',
    })
    all.push(...result.rows)
    if (result.rows.length < MAX_POS_STOCK_BATCH_PAGE_SIZE) break
    page += 1
  }
  return all
}

/** One page of POS stock (≤1000 rows). Stable order: name → sku → id. */
export async function fetchPosStockPageServer(offset = 0, limit = FETCH_PAGE_SIZE): Promise<PosStockPageResult> {
  const pageSize = Math.min(FETCH_PAGE_SIZE, Math.max(1, Math.trunc(limit) || FETCH_PAGE_SIZE))
  const page = Math.floor(Math.max(0, Math.trunc(offset) || 0) / pageSize) + 1
  const result = await queryPosStockListServer({
    page,
    pageSize,
    allowLargePageSize: true,
    countMode: 'exact',
  })
  return {
    items: result.rows,
    total: result.totalCount,
    offset: (page - 1) * pageSize,
    limit: pageSize,
  }
}

export async function fetchAllPosStockServer(): Promise<PosStockItem[]> {
  const first = await fetchPosStockPageServer(0, FETCH_PAGE_SIZE)
  if (first.total === 0) return []

  const all: PosStockItem[] = [...first.items]
  const pageCount = Math.ceil(first.total / FETCH_PAGE_SIZE)

  for (let startPage = 1; startPage < pageCount; startPage += FETCH_PARALLEL_PAGES) {
    const waveEnd = Math.min(startPage + FETCH_PARALLEL_PAGES, pageCount)
    const pageRequests = []
    for (let page = startPage; page < waveEnd; page += 1) {
      pageRequests.push(fetchPosStockPageServer(page * FETCH_PAGE_SIZE, FETCH_PAGE_SIZE))
    }
    const pages = await Promise.all(pageRequests)
    for (const page of pages) {
      all.push(...page.items)
    }
  }

  return all
}

/**
 * All POS Stock rows for an exact Name (case-insensitive).
 * Used by product Item Code → variants sync (sizes, SKU, barcode, prices, qty).
 */
export async function fetchPosStockRowsByNameServer(name: string): Promise<PosStockItem[]> {
  const key = String(name ?? '').trim()
  if (!key) return []

  const admin = getSupabaseAdmin()
  const escaped = escapeIlike(key)
  const all: PosStockItem[] = []
  let from = 0

  for (;;) {
    const { data, error } = await admin
      .from('pos_stock')
      .select(POS_STOCK_SELECT)
      .ilike('name', escaped)
      .order('sku', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)

    if (error) throw new Error(error.message)
    const batch = (data ?? []).map((row) => rowToPosStockItem(row as Record<string, unknown>))
    all.push(...batch)
    if (batch.length < FETCH_PAGE_SIZE) break
    from += FETCH_PAGE_SIZE
  }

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
  brand: string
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
        brand: row.brand,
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
