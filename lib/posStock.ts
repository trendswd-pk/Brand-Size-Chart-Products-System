import { supabase } from './supabase'
import { formatProductPrice } from './productDetails'

export type PosStockItem = {
  id: string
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
  shopify_status: string | null
  shopify_quantity: number | null
  shopify_available_quantity: number | null
  shopify_committed_quantity: number | null
  shopify_checked_at: string | null
  created_at: string
  updated_at: string
}

export type PosStockInput = {
  name: string
  sku?: string
  barcode?: string
  brand?: string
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
  'id, name, sku, barcode, brand, category, product_type, size, color, stuff, quantity, base_price, discount_percent, sale_price, shopify_status, shopify_quantity, shopify_available_quantity, shopify_committed_quantity, shopify_checked_at, created_at, updated_at'

type PosStockCacheEntry = {
  items: PosStockItem[]
  fetchedAt: number
}

let posStockCache: PosStockCacheEntry | null = null
let posStockFetchPromise: Promise<PosStockItem[]> | null = null
let posStockSkuPriceIndexCache: Map<string, PosStockSkuPrices> | null = null

export function normalizePosStockSku(value: string | null | undefined): string {
  return String(value ?? '').trim().toUpperCase()
}

export type PosStockSkuPrices = {
  retail_price: number | null
  sale_price: number | null
  quantity: number | null
}

export function buildPosStockSkuPriceIndex(
  items: Array<{ sku: string; base_price: number | null; sale_price: number | null; quantity?: number | null }>
): Map<string, PosStockSkuPrices> {
  const index = new Map<string, PosStockSkuPrices>()
  for (const item of items) {
    const key = normalizePosStockSku(item.sku)
    if (!key) continue
    index.set(key, {
      retail_price:
        item.base_price === null || item.base_price === undefined || !Number.isFinite(Number(item.base_price))
          ? null
          : Number(item.base_price),
      sale_price:
        item.sale_price === null || item.sale_price === undefined || !Number.isFinite(Number(item.sale_price))
          ? null
          : Number(item.sale_price),
      quantity:
        item.quantity === null || item.quantity === undefined || !Number.isFinite(Number(item.quantity))
          ? null
          : Math.trunc(Number(item.quantity)),
    })
  }
  return index
}

/**
 * @deprecated Prefer by-name / list APIs. Full-catalog price index floods Supabase on large tables.
 * Returns cache only; does not download the catalog.
 */
export async function fetchPosStockSkuPriceIndex(options?: { force?: boolean }): Promise<Map<string, PosStockSkuPrices>> {
  if (!options?.force && posStockSkuPriceIndexCache) {
    return posStockSkuPriceIndexCache
  }
  const cached = readPosStockCache()
  if (cached && cached.length > 0) {
    posStockSkuPriceIndexCache = buildPosStockSkuPriceIndex(cached)
    return posStockSkuPriceIndexCache
  }
  return new Map()
}

/**
 * @deprecated Prefer `/api/pos-stock/by-name` or paginated list. Avoids downloading 45k+ rows.
 * Returns in-memory cache only — never triggers a full offset crawl.
 */
export async function fetchPosStockItemsForLookup(options?: { force?: boolean }): Promise<PosStockItem[]> {
  void options
  const cached = readPosStockCache()
  return cached ?? []
}

export function invalidatePosStockCache(): void {
  posStockCache = null
  posStockFetchPromise = null
  posStockSkuPriceIndexCache = null
}

export function readPosStockCache(): PosStockItem[] | null {
  return posStockCache?.items ?? null
}

export function patchPosStockAvailableCache(
  patches: Array<{ id: string; shopify_available_quantity: number; shopify_checked_at: string }>
): void {
  if (!posStockCache || patches.length === 0) return
  const byId = new Map(patches.map((patch) => [patch.id, patch]))
  posStockCache.items = posStockCache.items.map((item) => {
    const patch = byId.get(item.id)
    if (!patch) return item
    return {
      ...item,
      shopify_available_quantity: patch.shopify_available_quantity,
      shopify_checked_at: patch.shopify_checked_at,
    }
  })
}

export function patchPosStockCache(
  patches: Array<{
    id: string
    shopify_status: string | null
    shopify_quantity: number | null
    shopify_available_quantity: number | null
    shopify_committed_quantity: number | null
    shopify_checked_at: string | null
  }>
): void {
  if (!posStockCache || patches.length === 0) return
  const byId = new Map(patches.map((patch) => [patch.id, patch]))
  posStockCache.items = posStockCache.items.map((item) => {
    const patch = byId.get(item.id)
    if (!patch) return item
    return {
      ...item,
      shopify_status: patch.shopify_status,
      shopify_quantity: patch.shopify_quantity,
      shopify_available_quantity: patch.shopify_available_quantity,
      shopify_committed_quantity: patch.shopify_committed_quantity,
      shopify_checked_at: patch.shopify_checked_at,
    }
  })
}

function appendPosStockCacheItem(item: PosStockItem): void {
  if (posStockCache) {
    posStockCache.items = [...posStockCache.items, item]
    return
  }
  invalidatePosStockCache()
}

function replacePosStockCacheItem(item: PosStockItem): void {
  if (posStockCache) {
    posStockCache.items = posStockCache.items.map((row) => (row.id === item.id ? item : row))
    return
  }
  invalidatePosStockCache()
}

function removePosStockCacheItems(ids: string[]): void {
  if (!posStockCache) return
  const idSet = new Set(ids)
  posStockCache.items = posStockCache.items.filter((row) => !idSet.has(row.id))
}

/** Courier-style list defaults (mirrored on the server). */
export const DEFAULT_POS_STOCK_LIST_PAGE_SIZE = 50
export const POS_STOCK_SEARCH_DEBOUNCE_MS = 500

const POS_STOCK_CLIENT_PAGE_SIZE = 1000
const POS_STOCK_CLIENT_PARALLEL_PAGES = 4

type PosStockApiPage = {
  items?: PosStockItem[]
  total?: number
  error?: string
}

export type PosStockListClientFilters = {
  shopifyStatus?: 'all' | 'on_shopify' | 'not_on_shopify' | 'brand_mismatch' | 'no_sku' | 'unchecked'
  hideZeroQuantity?: boolean
  hideZeroShopifyOnHand?: boolean
  hideZeroShopifyAvailable?: boolean
  hideZeroShopifyCommitted?: boolean
  hideZeroNetQty?: boolean
  notListedOnAnyWebsite?: boolean
  stuff?: string
  category?: string
  brand?: string
}

export type PosStockListClientQuery = {
  page: number
  pageSize?: number
  search?: string
  filters?: PosStockListClientFilters
  columnFilters?: Record<string, string>
  sort?: { key: string; direction: 'asc' | 'desc' } | null
  signal?: AbortSignal
}

export type PosStockListClientResult = {
  rows: PosStockItem[]
  totalCount: number
  page: number
  pageSize: number
}

function buildPosStockListSearchParams(query: PosStockListClientQuery, extra?: Record<string, string>): URLSearchParams {
  const params = new URLSearchParams()
  params.set('list', '1')
  params.set('page', String(Math.max(1, query.page || 1)))
  params.set('pageSize', String(Math.max(1, query.pageSize ?? 50)))
  const search = String(query.search ?? '').trim()
  if (search) params.set('q', search)

  const f = query.filters ?? {}
  if (f.shopifyStatus && f.shopifyStatus !== 'all') params.set('shopifyStatus', f.shopifyStatus)
  if (f.hideZeroQuantity) params.set('hideZeroQuantity', '1')
  if (f.hideZeroShopifyOnHand) params.set('hideZeroShopifyOnHand', '1')
  if (f.hideZeroShopifyAvailable) params.set('hideZeroShopifyAvailable', '1')
  if (f.hideZeroShopifyCommitted) params.set('hideZeroShopifyCommitted', '1')
  if (f.hideZeroNetQty) params.set('hideZeroNetQty', '1')
  if (f.notListedOnAnyWebsite) params.set('notListedOnAnyWebsite', '1')
  if (f.stuff?.trim()) params.set('stuff', f.stuff.trim())
  if (f.category?.trim()) params.set('category', f.category.trim())
  if (f.brand?.trim()) params.set('brand', f.brand.trim())

  for (const [key, value] of Object.entries(query.columnFilters ?? {})) {
    const trimmed = String(value ?? '').trim()
    if (trimmed) params.set(`cf_${key}`, trimmed)
  }

  if (query.sort?.key) {
    params.set('sort', `${query.sort.key}:${query.sort.direction === 'desc' ? 'desc' : 'asc'}`)
  }

  if (extra) {
    for (const [key, value] of Object.entries(extra)) params.set(key, value)
  }
  return params
}

/** Courier-style list page — only the current slice (default 50 rows). */
export async function fetchPosStockListPage(query: PosStockListClientQuery): Promise<PosStockListClientResult> {
  const params = buildPosStockListSearchParams(query)
  const res = await fetch(`/api/pos-stock?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    signal: query.signal,
  })
  const payload = (await res.json().catch(() => ({}))) as PosStockListClientResult & { error?: string }
  if (!res.ok || !Array.isArray(payload.rows)) {
    throw new Error(payload.error || 'Failed to load POS stock.')
  }
  return {
    rows: payload.rows,
    totalCount: typeof payload.totalCount === 'number' ? payload.totalCount : payload.rows.length,
    page: payload.page ?? query.page,
    pageSize: payload.pageSize ?? query.pageSize ?? 50,
  }
}

/** All matching ids for bulk verify/push/delete (server pages through the catalog). */
export async function fetchPosStockMatchingIds(
  query: Omit<PosStockListClientQuery, 'page' | 'pageSize' | 'signal'>
): Promise<string[]> {
  const params = buildPosStockListSearchParams({ ...query, page: 1, pageSize: 50 }, { ids: '1' })
  const res = await fetch(`/api/pos-stock?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as { ids?: string[]; error?: string }
  if (!res.ok || !Array.isArray(payload.ids)) {
    throw new Error(payload.error || 'Failed to load POS stock ids.')
  }
  return payload.ids
}

/** All matching rows for CSV export. */
export async function fetchPosStockMatchingRows(
  query: Omit<PosStockListClientQuery, 'page' | 'pageSize' | 'signal'>
): Promise<PosStockItem[]> {
  const params = buildPosStockListSearchParams({ ...query, page: 1, pageSize: 50 }, { export: '1' })
  const res = await fetch(`/api/pos-stock?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as { rows?: PosStockItem[]; error?: string }
  if (!res.ok || !Array.isArray(payload.rows)) {
    throw new Error(payload.error || 'Failed to export POS stock.')
  }
  return payload.rows
}

async function fetchPosStockApiPage(offset: number, limit: number): Promise<{ items: PosStockItem[]; total: number }> {
  const res = await fetch(`/api/pos-stock?offset=${offset}&limit=${limit}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as PosStockApiPage
  if (!res.ok || !Array.isArray(payload.items)) {
    throw new Error(payload.error || 'Failed to load POS stock.')
  }
  return {
    items: payload.items,
    total: typeof payload.total === 'number' ? payload.total : payload.items.length,
  }
}

/**
 * Full catalog hydrate for lookups/import matching.
 * Uses hasMore (chunk length) so a bad/missing count cannot stall at the first page.
 */
async function fetchPosStockItemsFromApi(
  onProgress?: (items: PosStockItem[], meta: { total: number; done: boolean }) => void
): Promise<PosStockItem[]> {
  const all: PosStockItem[] = []
  let offset = 0
  let reportedTotal = 0
  let hasMore = true

  while (hasMore) {
    const waveRequests = []
    for (let i = 0; i < POS_STOCK_CLIENT_PARALLEL_PAGES && hasMore; i += 1) {
      const pageOffset = offset + i * POS_STOCK_CLIENT_PAGE_SIZE
      waveRequests.push(fetchPosStockApiPage(pageOffset, POS_STOCK_CLIENT_PAGE_SIZE))
    }
    const pages = await Promise.all(waveRequests)
    let shortPage = false
    for (const page of pages) {
      if (page.total > reportedTotal) reportedTotal = page.total
      all.push(...page.items)
      if (page.items.length < POS_STOCK_CLIENT_PAGE_SIZE) shortPage = true
    }
    offset += pages.length * POS_STOCK_CLIENT_PAGE_SIZE
    hasMore = !shortPage && pages.every((page) => page.items.length === POS_STOCK_CLIENT_PAGE_SIZE)
    const total = Math.max(reportedTotal, all.length)
    onProgress?.(all, { total, done: !hasMore })
  }

  return all
}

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
    shopify_status: row.shopify_status === null || row.shopify_status === undefined || row.shopify_status === '' ? null : String(row.shopify_status),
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
    shopify_checked_at: row.shopify_checked_at === null || row.shopify_checked_at === undefined || row.shopify_checked_at === '' ? null : String(row.shopify_checked_at),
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
    brand: parseOptionalText(input.brand),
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

export async function fetchPosStockItems(options?: {
  force?: boolean
  onProgress?: (items: PosStockItem[], meta: { total: number; done: boolean }) => void
}): Promise<PosStockItem[]> {
  if (!options?.force && posStockCache) {
    options?.onProgress?.(posStockCache.items, { total: posStockCache.items.length, done: true })
    return posStockCache.items
  }

  if (!options?.force && posStockFetchPromise) {
    return posStockFetchPromise
  }

  posStockFetchPromise = fetchPosStockItemsFromApi((items, meta) => {
    posStockCache = { items, fetchedAt: Date.now() }
    options?.onProgress?.(items, meta)
  })
    .then((items) => {
      posStockCache = { items, fetchedAt: Date.now() }
      return items
    })
    .finally(() => {
      posStockFetchPromise = null
    })

  return posStockFetchPromise
}

export async function createPosStockItem(input: PosStockInput): Promise<PosStockItem> {
  const payload = buildPayload(input)
  const { data, error } = await supabase.from('pos_stock').insert(payload).select(POS_STOCK_SELECT).single()
  if (error) throw new Error(error.message)
  const item = rowToPosStockItem(data as Record<string, unknown>)
  appendPosStockCacheItem(item)
  return item
}

export type PosStockBulkInsertResult = {
  inserted: number
  updated: number
  skipped: number
  errors: string[]
}

export type PosStockImportExistingRow = {
  id: string
  sku: string
}

/** Rows sent per request to /api/pos-stock/import (server writes in larger DB chunks). */
const POS_STOCK_IMPORT_REQUEST_BATCH = 2000

async function fetchPosStockSkuIndexFromApi(): Promise<PosStockImportExistingRow[]> {
  const res = await fetch('/api/pos-stock/import', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as {
    items?: PosStockImportExistingRow[]
    error?: string
  }
  if (!res.ok || !Array.isArray(payload.items)) {
    throw new Error(payload.error || 'Failed to load POS stock SKU index.')
  }
  return payload.items
}

async function postPosStockImportBatch(input: {
  inserts: ReturnType<typeof buildPayload>[]
  updates: Array<{ id: string } & ReturnType<typeof buildPayload>>
}): Promise<{ inserted: number; updated: number }> {
  const res = await fetch('/api/pos-stock/import', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const payload = (await res.json().catch(() => ({}))) as {
    inserted?: number
    updated?: number
    error?: string
  }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to import POS stock batch.')
  }
  return {
    inserted: Number(payload.inserted ?? 0),
    updated: Number(payload.updated ?? 0),
  }
}

export async function createPosStockItems(
  inputs: PosStockInput[],
  onProgress?: (done: number, total: number) => void,
  options?: { existingRows?: PosStockImportExistingRow[] }
): Promise<PosStockBulkInsertResult> {
  if (inputs.length === 0) return { inserted: 0, updated: 0, skipped: 0, errors: [] }

  type BuiltRow = { payload: ReturnType<typeof buildPayload> }
  const built: BuiltRow[] = []
  const buildErrors: string[] = []

  inputs.forEach((input, index) => {
    try {
      built.push({ payload: buildPayload(input) })
    } catch (err) {
      buildErrors.push(`Row ${index + 2}: ${err instanceof Error ? err.message : 'Invalid row.'}`)
    }
  })

  if (built.length === 0) {
    throw new Error(buildErrors[0] ?? 'No valid rows to import.')
  }

  // Same SKU in the file more than once → last row wins.
  const bySku = new Map<string, BuiltRow>()
  const noSkuRows: BuiltRow[] = []
  for (const entry of built) {
    const key = normalizePosStockSku(entry.payload.sku)
    if (!key) {
      noSkuRows.push(entry)
      continue
    }
    bySku.set(key, entry)
  }
  const uniqueRows = [...bySku.values(), ...noSkuRows]

  const existingRows = options?.existingRows ?? (await fetchPosStockSkuIndexFromApi())
  const skuToIds = new Map<string, string[]>()
  for (const item of existingRows) {
    const key = normalizePosStockSku(item.sku)
    if (!key || !item.id) continue
    const list = skuToIds.get(key) ?? []
    list.push(item.id)
    skuToIds.set(key, list)
  }

  const toInsert: ReturnType<typeof buildPayload>[] = []
  const toUpdate: Array<{ id: string } & ReturnType<typeof buildPayload>> = []

  for (const entry of uniqueRows) {
    const key = normalizePosStockSku(entry.payload.sku)
    const ids = key ? skuToIds.get(key) : undefined
    if (ids && ids.length > 0) {
      for (const id of ids) {
        toUpdate.push({ id, ...entry.payload })
      }
    } else {
      toInsert.push(entry.payload)
    }
  }

  let inserted = 0
  let updated = 0
  const totalWork = toInsert.length + toUpdate.length
  onProgress?.(0, Math.max(totalWork, 1))

  for (let i = 0; i < toInsert.length; i += POS_STOCK_IMPORT_REQUEST_BATCH) {
    const chunk = toInsert.slice(i, i + POS_STOCK_IMPORT_REQUEST_BATCH)
    const result = await postPosStockImportBatch({ inserts: chunk, updates: [] })
    inserted += result.inserted
    onProgress?.(inserted + updated, totalWork)
  }

  for (let i = 0; i < toUpdate.length; i += POS_STOCK_IMPORT_REQUEST_BATCH) {
    const chunk = toUpdate.slice(i, i + POS_STOCK_IMPORT_REQUEST_BATCH)
    const result = await postPosStockImportBatch({ inserts: [], updates: chunk })
    updated += result.updated
    onProgress?.(inserted + updated, totalWork)
  }

  invalidatePosStockCache()

  return {
    inserted,
    updated,
    skipped: inputs.length - built.length,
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
  const item = rowToPosStockItem(data as Record<string, unknown>)
  replacePosStockCacheItem(item)
  return item
}

export async function deletePosStockItem(id: string): Promise<void> {
  const { error } = await supabase.from('pos_stock').delete().eq('id', id)
  if (error) throw new Error(error.message)
  removePosStockCacheItems([id])
}

export async function deletePosStockItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const chunkSize = 500
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize)
    const { error } = await supabase.from('pos_stock').delete().in('id', chunk)
    if (error) throw new Error(error.message)
  }
  removePosStockCacheItems(ids)
}
