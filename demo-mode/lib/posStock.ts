import { formatProductPrice } from './productDetails'
import { ensureSeeded, newId, readJson, requireUserId, writeJson } from './demoStore'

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

export async function fetchPosStockSkuPriceIndex(options?: { force?: boolean }): Promise<Map<string, PosStockSkuPrices>> {
  if (!options?.force && posStockSkuPriceIndexCache) {
    return posStockSkuPriceIndexCache
  }

  const items = await fetchPosStockItemsForLookup({ force: options?.force })
  posStockSkuPriceIndexCache = buildPosStockSkuPriceIndex(items)
  return posStockSkuPriceIndexCache
}

export async function fetchPosStockItemsForLookup(options?: { force?: boolean }): Promise<PosStockItem[]> {
  if (!options?.force) {
    const cached = readPosStockCache()
    if (cached && cached.length > 0) return cached
  }

  return fetchPosStockItems(options)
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

function loadPosStock(userId: string): PosStockItem[] {
  ensureSeeded(userId)
  const items = readJson<PosStockItem[]>(userId, 'posStock', [])
  let changed = false
  const next = items.map((item) => {
    const seedId = String(item.id ?? '')
    const currentBrand = typeof item.brand === 'string' ? item.brand.trim() : ''
    if (seedId.startsWith('seed-pos-') && (!currentBrand || currentBrand === 'Trends WD')) {
      changed = true
      const outlet = seedId === 'seed-pos-4' || seedId === 'seed-pos-6' || seedId === 'seed-pos-8'
      return { ...item, brand: outlet ? 'Trends WD Outlet' : 'Trends WD Main' }
    }
    if (typeof item.brand === 'string' && item.brand.trim()) return item
    if (typeof item.brand === 'string') return item
    changed = true
    return { ...item, brand: '' }
  })
  if (changed) writeJson(userId, 'posStock', next)
  return next
}

function savePosStock(userId: string, items: PosStockItem[]): void {
  writeJson(userId, 'posStock', items)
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

export const DEFAULT_POS_STOCK_LIST_PAGE_SIZE = 50
export const POS_STOCK_SEARCH_DEBOUNCE_MS = 500

export type PosStockListClientFilters = {
  shopifyStatus?: 'all' | 'on_shopify' | 'not_on_shopify' | 'brand_mismatch' | 'no_sku' | 'unchecked'
  hideZeroQuantity?: boolean
  hideZeroShopifyOnHand?: boolean
  hideZeroShopifyAvailable?: boolean
  hideZeroShopifyCommitted?: boolean
  hideZeroNetQty?: boolean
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

function demoFilterPosStockItems(
  items: PosStockItem[],
  query: Omit<PosStockListClientQuery, 'page' | 'pageSize' | 'signal'>
): PosStockItem[] {
  const q = String(query.search ?? '').trim().toLowerCase()
  const f = query.filters ?? {}
  return items.filter((row) => {
    if (f.shopifyStatus && f.shopifyStatus !== 'all') {
      if (f.shopifyStatus === 'unchecked') {
        if (row.shopify_status) return false
      } else if (row.shopify_status !== f.shopifyStatus) {
        return false
      }
    }
    if (f.hideZeroQuantity && row.quantity === 0) return false
    if (f.hideZeroShopifyOnHand && (row.shopify_quantity === null || row.shopify_quantity === 0)) return false
    if (f.hideZeroShopifyAvailable && (row.shopify_available_quantity === null || row.shopify_available_quantity === 0))
      return false
    if (f.hideZeroShopifyCommitted && (row.shopify_committed_quantity === null || row.shopify_committed_quantity === 0))
      return false
    if (f.hideZeroNetQty) {
      if (row.shopify_committed_quantity === null) return false
      if (row.quantity - row.shopify_committed_quantity === 0) return false
    }
    if (q) {
      const hay = [row.name, row.sku, row.barcode, row.brand, row.category, row.product_type, row.size, row.color, row.stuff]
        .join(' ')
        .toLowerCase()
      if (!hay.includes(q)) return false
    }
    for (const [key, raw] of Object.entries(query.columnFilters ?? {})) {
      const needle = String(raw ?? '').trim().toLowerCase()
      if (!needle) continue
      const value = String((row as Record<string, unknown>)[key] ?? '').toLowerCase()
      if (!value.includes(needle)) return false
    }
    return true
  })
}

export async function fetchPosStockListPage(query: PosStockListClientQuery): Promise<PosStockListClientResult> {
  if (query.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  const all = await fetchPosStockItems()
  const filtered = demoFilterPosStockItems(all, query)
  const pageSize = Math.max(1, query.pageSize ?? DEFAULT_POS_STOCK_LIST_PAGE_SIZE)
  const page = Math.max(1, query.page || 1)
  const start = (page - 1) * pageSize
  return {
    rows: filtered.slice(start, start + pageSize),
    totalCount: filtered.length,
    page,
    pageSize,
  }
}

export async function fetchPosStockMatchingIds(
  query: Omit<PosStockListClientQuery, 'page' | 'pageSize' | 'signal'>
): Promise<string[]> {
  const all = await fetchPosStockItems()
  return demoFilterPosStockItems(all, query).map((row) => row.id)
}

export async function fetchPosStockMatchingRows(
  query: Omit<PosStockListClientQuery, 'page' | 'pageSize' | 'signal'>
): Promise<PosStockItem[]> {
  const all = await fetchPosStockItems()
  return demoFilterPosStockItems(all, query)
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

  posStockFetchPromise = Promise.resolve()
    .then(() => {
      const userId = requireUserId()
      const items = loadPosStock(userId).map((row) => rowToPosStockItem(row as unknown as Record<string, unknown>))
      posStockCache = { items, fetchedAt: Date.now() }
      options?.onProgress?.(items, { total: items.length, done: true })
      return items
    })
    .finally(() => {
      posStockFetchPromise = null
    })

  return posStockFetchPromise
}

export async function createPosStockItem(input: PosStockInput): Promise<PosStockItem> {
  const userId = requireUserId()
  const payload = buildPayload(input)
  const now = new Date().toISOString()
  const item = rowToPosStockItem({
    ...payload,
    id: newId('pos'),
    shopify_status: null,
    shopify_quantity: null,
    shopify_available_quantity: null,
    shopify_committed_quantity: null,
    shopify_checked_at: null,
    created_at: now,
    updated_at: now,
  })
  const items = loadPosStock(userId)
  items.push(item)
  savePosStock(userId, items)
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

export async function createPosStockItems(
  inputs: PosStockInput[],
  onProgress?: (done: number, total: number) => void,
  _options?: { existingRows?: PosStockImportExistingRow[] }
): Promise<PosStockBulkInsertResult> {
  if (inputs.length === 0) return { inserted: 0, updated: 0, skipped: 0, errors: [] }

  const userId = requireUserId()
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

  const items = loadPosStock(userId)
  const skuToIndexes = new Map<string, number[]>()
  items.forEach((item, index) => {
    const key = normalizePosStockSku(item.sku)
    if (!key) return
    const list = skuToIndexes.get(key) ?? []
    list.push(index)
    skuToIndexes.set(key, list)
  })

  const now = new Date().toISOString()
  let inserted = 0
  let updated = 0
  onProgress?.(0, uniqueRows.length)

  for (let i = 0; i < uniqueRows.length; i += 1) {
    const payload = uniqueRows[i].payload
    const key = normalizePosStockSku(payload.sku)
    const indexes = key ? skuToIndexes.get(key) : undefined

    if (indexes && indexes.length > 0) {
      for (const idx of indexes) {
        items[idx] = rowToPosStockItem({
          ...items[idx],
          ...payload,
          id: items[idx].id,
          updated_at: now,
        } as unknown as Record<string, unknown>)
      }
      updated += 1
    } else {
      const item = rowToPosStockItem({
        ...payload,
        id: newId('pos'),
        shopify_status: null,
        shopify_quantity: null,
        shopify_available_quantity: null,
        shopify_committed_quantity: null,
        shopify_checked_at: null,
        created_at: now,
        updated_at: now,
      })
      items.push(item)
      if (key) {
        skuToIndexes.set(key, [items.length - 1])
      }
      inserted += 1
    }
    onProgress?.(i + 1, uniqueRows.length)
  }

  savePosStock(userId, items)
  invalidatePosStockCache()

  return {
    inserted,
    updated,
    skipped: inputs.length - built.length,
    errors: buildErrors,
  }
}

export async function updatePosStockItem(id: string, input: PosStockInput): Promise<PosStockItem> {
  const userId = requireUserId()
  const payload = buildPayload(input)
  const items = loadPosStock(userId)
  const idx = items.findIndex((row) => row.id === id)
  if (idx < 0) throw new Error('POS stock item not found.')
  const item = rowToPosStockItem({
    ...items[idx],
    ...payload,
    id,
    updated_at: new Date().toISOString(),
  } as unknown as Record<string, unknown>)
  items[idx] = item
  savePosStock(userId, items)
  replacePosStockCacheItem(item)
  return item
}

export async function deletePosStockItem(id: string): Promise<void> {
  const userId = requireUserId()
  savePosStock(
    userId,
    loadPosStock(userId).filter((row) => row.id !== id)
  )
  removePosStockCacheItems([id])
}

export async function deletePosStockItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const userId = requireUserId()
  const idSet = new Set(ids)
  savePosStock(
    userId,
    loadPosStock(userId).filter((row) => !idSet.has(row.id))
  )
  removePosStockCacheItems(ids)
}

/** Persist Shopify status patches into the demo store (used by mocked Shopify helpers). */
export function persistPosStockShopifyPatches(
  patches: Array<{
    id: string
    shopify_status?: string | null
    shopify_quantity?: number | null
    shopify_available_quantity?: number | null
    shopify_committed_quantity?: number | null
    shopify_checked_at?: string | null
  }>
): void {
  if (patches.length === 0) return
  const userId = requireUserId()
  const byId = new Map(patches.map((p) => [p.id, p]))
  const items = loadPosStock(userId).map((item) => {
    const patch = byId.get(item.id)
    if (!patch) return item
    return {
      ...item,
      ...(patch.shopify_status !== undefined ? { shopify_status: patch.shopify_status } : {}),
      ...(patch.shopify_quantity !== undefined ? { shopify_quantity: patch.shopify_quantity } : {}),
      ...(patch.shopify_available_quantity !== undefined
        ? { shopify_available_quantity: patch.shopify_available_quantity }
        : {}),
      ...(patch.shopify_committed_quantity !== undefined
        ? { shopify_committed_quantity: patch.shopify_committed_quantity }
        : {}),
      ...(patch.shopify_checked_at !== undefined ? { shopify_checked_at: patch.shopify_checked_at } : {}),
      updated_at: new Date().toISOString(),
    }
  })
  savePosStock(userId, items)
}
