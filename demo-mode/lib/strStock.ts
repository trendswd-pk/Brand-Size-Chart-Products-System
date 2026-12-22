import { ensureSeeded, newId, readJson, requireUserId, writeJson } from './demoStore'
import { requireDemoShopifyStore } from '@/lib/connectedShopifyStoresClient'

export type StrStockItem = {
  id: string
  sku: string
  barcode: string
  received_quantity: number
  shopify_quantity: number | null
  shopify_admin_url: string | null
  shopify_status: string | null
  shopify_checked_at: string | null
  created_at: string
  updated_at: string
}

export type StrStockInput = {
  sku?: string
  barcode?: string
  received_quantity?: string | number | null
}

export function normalizeStrStockSku(value: string | null | undefined): string {
  return String(value ?? '').trim().toUpperCase()
}

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
}

function parseNonNegInt(value: unknown, fallback = 0): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return fallback
  return Math.trunc(n)
}

function buildPayload(input: StrStockInput): {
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

function loadStrStock(userId: string): StrStockItem[] {
  ensureSeeded(userId)
  return readJson<StrStockItem[]>(userId, 'strStock', [])
}

function saveStrStock(userId: string, items: StrStockItem[]): void {
  writeJson(userId, 'strStock', items)
}

export async function fetchStrStockList(options?: {
  page?: number
  pageSize?: number
  search?: string
  shopifyStatus?: string
  signal?: AbortSignal
}): Promise<{ rows: StrStockItem[]; totalCount: number }> {
  if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  const userId = requireUserId()
  let items = loadStrStock(userId)
  const search = String(options?.search ?? '').trim().toLowerCase()
  if (search) {
    items = items.filter(
      (row) =>
        row.sku.toLowerCase().includes(search) || row.barcode.toLowerCase().includes(search)
    )
  }
  const status = String(options?.shopifyStatus ?? 'all').trim()
  if (status && status !== 'all') {
    if (status === 'unchecked') {
      items = items.filter((row) => !row.shopify_status)
    } else {
      items = items.filter((row) => row.shopify_status === status)
    }
  }
  items = [...items].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
  const page = Math.max(1, options?.page ?? 1)
  const pageSize = Math.max(1, options?.pageSize ?? 50)
  const start = (page - 1) * pageSize
  return {
    rows: items.slice(start, start + pageSize),
    totalCount: items.length,
  }
}

export async function createStrStockItem(input: StrStockInput): Promise<StrStockItem> {
  const userId = requireUserId()
  const payload = buildPayload(input)
  const now = new Date().toISOString()
  const item: StrStockItem = {
    id: newId('str'),
    ...payload,
    shopify_quantity: null,
    shopify_admin_url: null,
    shopify_status: null,
    shopify_checked_at: null,
    created_at: now,
    updated_at: now,
  }
  const items = loadStrStock(userId)
  items.push(item)
  saveStrStock(userId, items)
  return item
}

export async function updateStrStockItem(id: string, input: StrStockInput): Promise<StrStockItem> {
  const userId = requireUserId()
  const payload = buildPayload(input)
  const items = loadStrStock(userId)
  const index = items.findIndex((row) => row.id === id)
  if (index < 0) throw new Error('STR stock item not found.')
  const updated: StrStockItem = {
    ...items[index],
    ...payload,
    updated_at: new Date().toISOString(),
  }
  items[index] = updated
  saveStrStock(userId, items)
  return updated
}

export async function deleteStrStockItem(id: string): Promise<void> {
  const userId = requireUserId()
  const items = loadStrStock(userId).filter((row) => row.id !== id)
  saveStrStock(userId, items)
}

export async function fetchStrStockMatchingIds(options?: {
  search?: string
  shopifyStatus?: string
}): Promise<string[]> {
  const userId = requireUserId()
  let items = loadStrStock(userId)
  const search = String(options?.search ?? '').trim().toLowerCase()
  if (search) {
    items = items.filter(
      (row) => row.sku.toLowerCase().includes(search) || row.barcode.toLowerCase().includes(search)
    )
  }
  const status = String(options?.shopifyStatus ?? 'all').trim()
  if (status && status !== 'all') {
    if (status === 'unchecked') items = items.filter((row) => !row.shopify_status)
    else items = items.filter((row) => row.shopify_status === status)
  }
  return items.map((row) => row.id)
}

export async function deleteStrStockItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const userId = requireUserId()
  const idSet = new Set(ids)
  saveStrStock(
    userId,
    loadStrStock(userId).filter((row) => !idSet.has(row.id))
  )
}

export type StrStockImportResult = {
  inserted: number
  updated: number
  skipped: number
  errors: string[]
}

function normalizeStrStockCsvHeader(cell: string): string {
  return cell.toLowerCase().replace(/\s+/g, '_')
}

function parseStrStockCsvRow(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (ch === ',' && !inQuotes) {
      cells.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  cells.push(current.trim())
  return cells
}

function findQtyColumnIndex(headerCells: string[]): number {
  const preferred = [
    'received_quantity',
    'received_qty',
    'str_quantity',
    'str_qty',
    'quantity_on_hand',
    'quantity',
    'qty',
  ]
  for (const key of preferred) {
    const idx = headerCells.findIndex((h) => h === key)
    if (idx >= 0) return idx
  }
  return -1
}

function findStrStockCsvHeaderIndex(lines: string[]): number {
  for (let i = 0; i < lines.length; i += 1) {
    const headerCells = parseStrStockCsvRow(lines[i] ?? '').map(normalizeStrStockCsvHeader)
    const skuIdx = headerCells.findIndex((h) => h === 'sku')
    if (skuIdx < 0) continue
    const hasSupport = headerCells.some(
      (h) =>
        h === 'barcode' ||
        h === 'bar_code' ||
        h === 'product_name' ||
        h === 'received_quantity' ||
        h === 'received_qty' ||
        h === 'str_quantity' ||
        h === 'str_qty' ||
        h === 'dispatched_quantity' ||
        h === 'quantity' ||
        h === 'qty'
    )
    if (hasSupport || skuIdx > 0) return i
  }
  return -1
}

export async function importStrStockCsv(
  file: File,
  onProgress?: (done: number, total: number) => void
): Promise<StrStockImportResult> {
  const text = await file.text()
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length === 0) {
    return { inserted: 0, updated: 0, skipped: 0, errors: ['CSV file is empty.'] }
  }

  const headerIndex = findStrStockCsvHeaderIndex(lines)
  if (headerIndex < 0) {
    return {
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: ['CSV must include a SKU column (header row can be below title/metadata rows).'],
    }
  }

  const headerCells = parseStrStockCsvRow(lines[headerIndex] ?? '').map(normalizeStrStockCsvHeader)
  const skuIdx = headerCells.findIndex((h) => h === 'sku')
  const barcodeIdx = headerCells.findIndex((h) => h === 'barcode' || h === 'bar_code')
  const qtyIdx = findQtyColumnIndex(headerCells)
  if (skuIdx < 0) {
    return { inserted: 0, updated: 0, skipped: 0, errors: ['CSV must include a SKU column.'] }
  }

  const rows: StrStockInput[] = []
  for (let i = headerIndex + 1; i < lines.length; i += 1) {
    const cells = parseStrStockCsvRow(lines[i] ?? '')
    const sku = String(cells[skuIdx] ?? '').trim()
    if (!sku) continue
    if (normalizeStrStockCsvHeader(sku) === 'sku') continue
    rows.push({
      sku,
      barcode: barcodeIdx >= 0 ? String(cells[barcodeIdx] ?? '').trim() : '',
      received_quantity: qtyIdx >= 0 ? String(cells[qtyIdx] ?? '0').trim() : '0',
    })
  }

  if (rows.length === 0) {
    return { inserted: 0, updated: 0, skipped: 0, errors: ['No data rows found in CSV.'] }
  }

  onProgress?.(0, rows.length)

  const userId = requireUserId()
  const items = loadStrStock(userId)
  const skuToIndex = new Map<string, number>()
  items.forEach((item, index) => {
    const key = normalizeStrStockSku(item.sku)
    if (key) skuToIndex.set(key, index)
  })

  let inserted = 0
  let updated = 0
  const bySku = new Map<string, StrStockInput>()
  for (const row of rows) {
    bySku.set(normalizeStrStockSku(row.sku), row)
  }

  const now = new Date().toISOString()
  for (const row of bySku.values()) {
    const payload = buildPayload(row)
    const key = normalizeStrStockSku(payload.sku)
    const existingIndex = skuToIndex.get(key)
    if (existingIndex !== undefined) {
      items[existingIndex] = {
        ...items[existingIndex],
        ...payload,
        updated_at: now,
      }
      updated += 1
    } else {
      const item: StrStockItem = {
        id: newId('str'),
        ...payload,
        shopify_quantity: null,
        shopify_admin_url: null,
        shopify_status: null,
        shopify_checked_at: null,
        created_at: now,
        updated_at: now,
      }
      skuToIndex.set(key, items.length)
      items.push(item)
      inserted += 1
    }
  }

  saveStrStock(userId, items)
  onProgress?.(rows.length, rows.length)
  return { inserted, updated, skipped: 0, errors: [] }
}

export async function verifyStrStockWithShopify(input: {
  ids?: string[]
  storeId: string
}): Promise<{
  checked: number
  onShopify: number
  notOnShopify: number
  noSku: number
  draftOnShopify: number
  archivedOnShopify: number
  shopifySkuCount: number
  storeName?: string
  storeDomain?: string
  updates: Array<{
    id: string
    shopify_status: string
    shopify_checked_at: string
  }>
}> {
  const store = requireDemoShopifyStore(input.storeId)
  const userId = requireUserId()
  const items = loadStrStock(userId)
  const idSet = input.ids && input.ids.length > 0 ? new Set(input.ids) : null
  const checkedAt = new Date().toISOString()
  const updates: Array<{ id: string; shopify_status: string; shopify_checked_at: string }> = []

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]
    if (idSet && !idSet.has(item.id)) continue
    const hasSku = Boolean(item.sku?.trim())
    const status = !hasSku
      ? 'no_sku'
      : item.shopify_status && item.shopify_status !== 'not_on_shopify'
        ? item.shopify_status
        : 'on_shopify'
    const shopify_quantity =
      status === 'no_sku' || status === 'not_on_shopify'
        ? null
        : Math.max(0, item.shopify_quantity ?? item.received_quantity)
    const shopify_admin_url =
      status === 'no_sku' || status === 'not_on_shopify'
        ? null
        : item.shopify_admin_url ||
          `https://${store.domain}/admin/products/1000${i}/variants/2000${i}`
    items[i] = {
      ...item,
      shopify_status: status,
      shopify_quantity,
      shopify_admin_url,
      shopify_checked_at: checkedAt,
      updated_at: checkedAt,
    }
    updates.push({ id: item.id, shopify_status: status, shopify_checked_at: checkedAt })
  }

  saveStrStock(userId, items)

  return {
    checked: updates.length,
    onShopify: updates.filter((u) => u.shopify_status === 'on_shopify').length,
    notOnShopify: updates.filter((u) => u.shopify_status === 'not_on_shopify').length,
    noSku: updates.filter((u) => u.shopify_status === 'no_sku').length,
    draftOnShopify: updates.filter((u) => u.shopify_status === 'draft_on_shopify').length,
    archivedOnShopify: updates.filter((u) => u.shopify_status === 'archived_on_shopify').length,
    shopifySkuCount: updates.filter((u) => u.shopify_status === 'on_shopify').length,
    storeName: store.shop_name || store.domain,
    storeDomain: store.domain,
    updates,
  }
}

export type PushStrStockResult = {
  updated: number
  skusPushed: number
  skippedNoSku: number
  skippedZeroQty: number
  skippedNotOnShopify: number
  skippedNotVerified: number
  storeName?: string
  storeDomain?: string
}

const ON_SHOPIFY_STATUSES = new Set(['on_shopify', 'draft_on_shopify', 'archived_on_shopify'])

/** Demo Mode: mock additive push — only counts verified SKUs with qty > 0. */
export async function pushStrStockToShopify(input: {
  ids?: string[]
  storeId: string
}): Promise<PushStrStockResult> {
  const store = requireDemoShopifyStore(input.storeId)
  const userId = requireUserId()
  const items = loadStrStock(userId)
  const idSet = input.ids && input.ids.length > 0 ? new Set(input.ids) : null
  const checkedAt = new Date().toISOString()

  let skippedNoSku = 0
  let skippedZeroQty = 0
  let skippedNotVerified = 0
  const bySku = new Map<string, { ids: string[] }>()

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]
    if (idSet && !idSet.has(item.id)) continue
    const key = normalizeStrStockSku(item.sku)
    if (!key) {
      skippedNoSku++
      continue
    }
    if (item.received_quantity <= 0) {
      skippedZeroQty++
      continue
    }
    if (!ON_SHOPIFY_STATUSES.has(String(item.shopify_status ?? ''))) {
      skippedNotVerified++
      continue
    }
    const existing = bySku.get(key)
    if (existing) existing.ids.push(item.id)
    else bySku.set(key, { ids: [item.id] })
    items[i] = {
      ...item,
      shopify_quantity: Math.max(0, (item.shopify_quantity ?? 0) + item.received_quantity),
      shopify_checked_at: checkedAt,
      updated_at: checkedAt,
    }
  }

  saveStrStock(userId, items)
  const updated = [...bySku.values()].reduce((sum, entry) => sum + entry.ids.length, 0)
  return {
    updated,
    skusPushed: bySku.size,
    skippedNoSku,
    skippedZeroQty,
    skippedNotOnShopify: 0,
    skippedNotVerified,
    storeName: store.shop_name || store.domain,
    storeDomain: store.domain,
  }
}
