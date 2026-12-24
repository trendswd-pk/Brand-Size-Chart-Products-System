export type StrStockItem = {
  id: string
  sku: string
  barcode: string
  brand: string
  received_quantity: number
  /** Shopify Available quantity synced on Verify Shopify. */
  shopify_quantity: number | null
  /** Shopify Admin URL for this SKU’s variant (synced on Verify). */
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

type StrStockApiList = {
  rows?: StrStockItem[]
  totalCount?: number
  error?: string
}

export async function fetchStrStockList(options?: {
  page?: number
  pageSize?: number
  search?: string
  shopifyStatus?: string
  brand?: string
  signal?: AbortSignal
}): Promise<{ rows: StrStockItem[]; totalCount: number }> {
  const params = new URLSearchParams()
  params.set('page', String(Math.max(1, options?.page ?? 1)))
  params.set('pageSize', String(Math.max(1, options?.pageSize ?? 50)))
  const search = String(options?.search ?? '').trim()
  if (search) params.set('q', search)
  const status = String(options?.shopifyStatus ?? 'all').trim()
  if (status && status !== 'all') params.set('shopifyStatus', status)
  const brand = String(options?.brand ?? '').trim()
  if (brand) params.set('brand', brand)

  const res = await fetch(`/api/str-stock?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    signal: options?.signal,
  })
  const payload = (await res.json().catch(() => ({}))) as StrStockApiList
  if (!res.ok || !Array.isArray(payload.rows)) {
    throw new Error(payload.error || 'Failed to load STR stock.')
  }
  return {
    rows: payload.rows,
    totalCount: typeof payload.totalCount === 'number' ? payload.totalCount : payload.rows.length,
  }
}

export async function createStrStockItem(input: StrStockInput): Promise<StrStockItem> {
  const res = await fetch('/api/str-stock', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const payload = (await res.json().catch(() => ({}))) as StrStockItem & { error?: string }
  if (!res.ok || !payload.id) {
    throw new Error(payload.error || 'Failed to create STR stock item.')
  }
  return payload
}

export async function updateStrStockItem(id: string, input: StrStockInput): Promise<StrStockItem> {
  const res = await fetch(`/api/str-stock?id=${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const payload = (await res.json().catch(() => ({}))) as StrStockItem & { error?: string }
  if (!res.ok || !payload.id) {
    throw new Error(payload.error || 'Failed to update STR stock item.')
  }
  return payload
}

export async function deleteStrStockItem(id: string): Promise<void> {
  const res = await fetch(`/api/str-stock?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  const payload = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(payload.error || 'Failed to delete STR stock item.')
}

export async function fetchStrStockMatchingIds(options?: {
  search?: string
  shopifyStatus?: string
  brand?: string
}): Promise<string[]> {
  const params = new URLSearchParams()
  params.set('ids', '1')
  const search = String(options?.search ?? '').trim()
  if (search) params.set('q', search)
  const status = String(options?.shopifyStatus ?? 'all').trim()
  if (status && status !== 'all') params.set('shopifyStatus', status)
  const brand = String(options?.brand ?? '').trim()
  if (brand) params.set('brand', brand)

  const res = await fetch(`/api/str-stock?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  })
  const payload = (await res.json().catch(() => ({}))) as { ids?: string[]; error?: string }
  if (!res.ok || !Array.isArray(payload.ids)) {
    throw new Error(payload.error || 'Failed to load STR stock ids.')
  }
  return payload.ids
}

export async function deleteStrStockItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const res = await fetch('/api/str-stock', {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  })
  const payload = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(payload.error || 'Failed to delete STR stock items.')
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

/** Locate the table header row (SKU + supporting column). Skips STR transfer title/metadata rows. */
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
  // Keep blank lines out of detection, but do not assume headers are on line 1 —
  // STOCK TRANSFER exports often put Product Name / SKU / … after title metadata.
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
    // Skip accidental repeat of the header inside the file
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

  const res = await fetch('/api/str-stock/import', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows }),
  })
  const payload = (await res.json().catch(() => ({}))) as StrStockImportResult & { error?: string }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to import STR stock.')
  }
  onProgress?.(rows.length, rows.length)
  return {
    inserted: payload.inserted ?? 0,
    updated: payload.updated ?? 0,
    skipped: payload.skipped ?? 0,
    errors: Array.isArray(payload.errors) ? payload.errors : [],
  }
}

export async function verifyStrStockWithShopify(input: {
  ids?: string[]
} = {}): Promise<{
  checked: number
  onShopify: number
  notOnShopify: number
  noSku: number
  draftOnShopify: number
  archivedOnShopify: number
  brandMismatch: number
  skippedUnmatchedBrand: number
  shopifySkuCount: number
  storeName?: string
  storeDomain?: string
  updates: Array<{
    id: string
    shopify_status: string
    shopify_checked_at: string
  }>
}> {
  const res = await fetch('/api/shopify/verify-str-stock', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const payload = (await res.json().catch(() => ({}))) as {
    checked?: number
    onShopify?: number
    notOnShopify?: number
    noSku?: number
    draftOnShopify?: number
    archivedOnShopify?: number
    brandMismatch?: number
    skippedUnmatchedBrand?: number
    shopifySkuCount?: number
    storeName?: string
    storeDomain?: string
    updates?: Array<{ id: string; shopify_status: string; shopify_checked_at: string }>
    error?: string
  }
  if (!res.ok) throw new Error(payload.error || 'Shopify verification failed.')
  return {
    checked: payload.checked ?? 0,
    onShopify: payload.onShopify ?? 0,
    notOnShopify: payload.notOnShopify ?? 0,
    noSku: payload.noSku ?? 0,
    draftOnShopify: payload.draftOnShopify ?? 0,
    archivedOnShopify: payload.archivedOnShopify ?? 0,
    brandMismatch: payload.brandMismatch ?? 0,
    skippedUnmatchedBrand: payload.skippedUnmatchedBrand ?? 0,
    shopifySkuCount: payload.shopifySkuCount ?? 0,
    storeName: payload.storeName,
    storeDomain: payload.storeDomain,
    updates: payload.updates ?? [],
  }
}

export type PushStrStockResult = {
  updated: number
  skusPushed: number
  skippedNoSku: number
  skippedZeroQty: number
  skippedNotOnShopify: number
  skippedNotVerified: number
  skippedUnmatchedBrand?: number
  storeName?: string
  storeDomain?: string
}

/** Add Received Quantity onto current Shopify Available (plus-only) for verified SKUs. */
export async function pushStrStockToShopify(input: {
  ids?: string[]
  brand?: string
} = {}): Promise<PushStrStockResult> {
  const res = await fetch('/api/shopify/push-str-stock', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const payload = (await res.json().catch(() => ({}))) as PushStrStockResult & { error?: string }
  if (!res.ok) throw new Error(payload.error || 'Failed to push STR stock to Shopify.')
  return {
    updated: payload.updated ?? 0,
    skusPushed: payload.skusPushed ?? 0,
    skippedNoSku: payload.skippedNoSku ?? 0,
    skippedZeroQty: payload.skippedZeroQty ?? 0,
    skippedNotOnShopify: payload.skippedNotOnShopify ?? 0,
    skippedNotVerified: payload.skippedNotVerified ?? 0,
    skippedUnmatchedBrand: payload.skippedUnmatchedBrand ?? 0,
    storeName: payload.storeName,
    storeDomain: payload.storeDomain,
  }
}
