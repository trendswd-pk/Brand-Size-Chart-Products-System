import {
  buildShopifyBodyHtml,
  getDescriptionGarmentTypeRows,
  normalizeDescriptionData,
  withAutoDescriptionFields,
  type ProductDescriptionData,
} from './productDescriptionHtml'
import { ensureSeeded, newId, readJson, requireUserId, writeJson } from './demoStore'
import type { GarmentTypeRow } from './sizeVariants'
import {
  normalizeProductVariantsData,
  normalizeProductCategory,
  withSyncedVariantRows,
  type ProductVariantsData,
} from './productVariants'

export type { ProductDescriptionData } from './productDescriptionHtml'
export type { ProductVariantsData, ProductVariantRow } from './productVariants'

export const PRODUCT_STATUS = {
  pending: 'Pending',
  processing: 'Processing',
  updated: 'Updated',
} as const

export type ProductStatus = (typeof PRODUCT_STATUS)[keyof typeof PRODUCT_STATUS]

const PRODUCT_STATUS_SET = new Set<string>(Object.values(PRODUCT_STATUS))

export function normalizeProductStatus(raw: unknown): ProductStatus {
  const s = String(raw ?? '').trim()
  if (PRODUCT_STATUS_SET.has(s)) return s as ProductStatus
  return PRODUCT_STATUS.pending
}

export function productStatusBadgeClass(status: string | ProductStatus): string {
  const normalized = normalizeProductStatus(status)
  const base = 'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold'
  if (normalized === PRODUCT_STATUS.updated) {
    return `${base} bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300`
  }
  if (normalized === PRODUCT_STATUS.processing) {
    return `${base} bg-primary-100 text-primary-800 dark:bg-primary-900/40 dark:text-primary-300`
  }
  return `${base} bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300`
}

export type ProductDetail = {
  id: string
  title: string
  item_code: string
  stuff: string
  product_type: string
  category: string
  status: ProductStatus
  discount_percent: number | null
  sale_price: number | null
  retail_price: number | null
  variant_grams: number | null
  size_chart_id: string | null
  /** Comma-separated Shopify custom collection handles, e.g. "formal, new-arrival, frock". */
  collection_handles: string
  body_html: string
  description_data: ProductDescriptionData
  variants_data: ProductVariantsData
  created_at: string
  updated_at: string
}

export type ProductDetailInput = {
  title: string
  item_code?: string
  stuff?: string
  product_type?: string
  category?: string
  status?: ProductStatus
  discount_percent?: string | number | null
  sale_price?: string | number | null
  retail_price?: string | number | null
  variant_grams?: string | number | null
  size_chart_id?: string | null
  collection_handles?: string | null
  description_data?: ProductDescriptionData
  variants_data?: ProductVariantsData
}

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
}

function parsePrice(value: unknown, label: string): number | null {
  if (value === null || value === undefined) return null
  const raw = String(value).trim()
  if (!raw) return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} must be a valid number.`)
  return Math.round(n * 100) / 100
}

function parseOptionalId(value: unknown): string | null {
  const raw = String(value ?? '').trim()
  return raw || null
}

/** Always pre-selected when creating a new Products Details row. */
export const DEFAULT_NEW_PRODUCT_COLLECTION_HANDLE = 'new-arrival'

/** Normalize a single Shopify collection handle (lowercase, hyphenated). */
export function normalizeCollectionHandle(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Parse comma / newline separated collection handles into a unique list. */
export function parseCollectionHandles(raw: unknown): string[] {
  const text = String(raw ?? '').trim()
  if (!text) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of text.split(/[,;\n]+/)) {
    const handle = normalizeCollectionHandle(part)
    if (!handle || seen.has(handle)) continue
    seen.add(handle)
    out.push(handle)
  }
  return out
}

/** Store collection handles as a stable comma-separated string. */
export function formatCollectionHandles(raw: unknown): string {
  return parseCollectionHandles(raw).join(', ')
}

/** Merge required handles into a collection list (required first, then existing unique). */
export function ensureCollectionHandles(raw: unknown, required: string[]): string {
  const requiredNorm = required
    .map((h) => normalizeCollectionHandle(h))
    .filter(Boolean)
  const existing = parseCollectionHandles(raw)
  const seen = new Set<string>()
  const out: string[] = []
  for (const handle of [...requiredNorm, ...existing]) {
    if (seen.has(handle)) continue
    seen.add(handle)
    out.push(handle)
  }
  return out.join(', ')
}

function rowToProductDetail(row: Record<string, unknown>, garmentTypeRows: GarmentTypeRow[]): ProductDetail {
  const discount = row.discount_percent
  const sale = row.sale_price
  const retail = row.retail_price
  const grams = row.variant_grams
  const description_data = normalizeDescriptionData(row.description_data, garmentTypeRows)
  const variants_data = normalizeProductVariantsData(row.variants_data)
  return {
    id: String(row.id ?? ''),
    title: parseOptionalText(row.title),
    item_code: parseOptionalText(row.item_code),
    stuff: parseOptionalText(row.stuff),
    product_type: parseOptionalText(row.product_type),
    category: parseOptionalText(row.category),
    status: normalizeProductStatus(row.status),
    discount_percent: discount === null || discount === undefined || discount === '' ? null : Number(discount),
    sale_price: sale === null || sale === undefined || sale === '' ? null : Number(sale),
    retail_price: retail === null || retail === undefined || retail === '' ? null : Number(retail),
    variant_grams: grams === null || grams === undefined || grams === '' ? null : Number(grams),
    size_chart_id: parseOptionalId(row.size_chart_id),
    collection_handles: formatCollectionHandles(row.collection_handles),
    body_html: String(row.body_html ?? ''),
    description_data,
    variants_data,
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

function buildPayload(input: ProductDetailInput, garmentTypeRows: GarmentTypeRow[]) {
  const title = parseOptionalText(input.title)
  if (!title) throw new Error('Title is required.')
  const item_code = parseOptionalText(input.item_code)
  if (!item_code) throw new Error('Item Code is required.')
  const stuff = parseOptionalText(input.stuff)
  if (!stuff) throw new Error('Stuff is required.')
  const product_type = parseOptionalText(input.product_type)
  if (!product_type) throw new Error('Type is required.')
  const category = normalizeProductCategory(parseOptionalText(input.category))
  if (!category) throw new Error('Category is required.')
  const status = normalizeProductStatus(input.status ?? PRODUCT_STATUS.pending)
  const retail_price = parsePrice(input.retail_price, 'Retail price')
  if (retail_price === null) throw new Error('Retail Price is required.')
  const discount_percent = parsePrice(input.discount_percent, 'Discount percent')
  if (discount_percent === null) throw new Error('Discount % is required.')
  const sale_price = parsePrice(input.sale_price, 'Sale price')
  if (sale_price === null) throw new Error('Sale Price is required.')
  const variant_grams = parsePrice(input.variant_grams, 'Variant grams')
  if (variant_grams === null) throw new Error('Variant Grams is required.')
  const size_chart_id = parseOptionalId(input.size_chart_id)
  if (!size_chart_id) throw new Error('Size Chart is required.')
  const collection_handles = formatCollectionHandles(input.collection_handles)
  if (!collection_handles) throw new Error('Shopify Collections are required.')

  const description_data = withAutoDescriptionFields(
    input.description_data
      ? normalizeDescriptionData(input.description_data, garmentTypeRows)
      : normalizeDescriptionData({}, garmentTypeRows),
    garmentTypeRows
  )
  const activeGarmentTypeRows = getDescriptionGarmentTypeRows(garmentTypeRows, description_data)
  const variants_data = withSyncedVariantRows(
    normalizeProductVariantsData(input.variants_data ?? {})
  )
  const body_html = buildShopifyBodyHtml(title, activeGarmentTypeRows, description_data)
  return {
    title,
    item_code,
    stuff,
    product_type,
    category,
    status,
    discount_percent,
    sale_price,
    retail_price,
    variant_grams,
    size_chart_id,
    collection_handles,
    body_html,
    description_data,
    variants_data,
  }
}

export function formatProductPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

function loadProducts(userId: string): ProductDetail[] {
  ensureSeeded(userId)
  return readJson<ProductDetail[]>(userId, 'products', [])
}

function saveProducts(userId: string, products: ProductDetail[]): void {
  writeJson(userId, 'products', products)
}

export async function fetchProductDetails(garmentTypeRows: GarmentTypeRow[]): Promise<ProductDetail[]> {
  const userId = requireUserId()
  const rows = loadProducts(userId)
  return rows
    .map((row) => rowToProductDetail(row as unknown as Record<string, unknown>, garmentTypeRows))
    .sort((a, b) => {
      const byUpdated = String(b.updated_at).localeCompare(String(a.updated_at))
      if (byUpdated !== 0) return byUpdated
      return a.title.localeCompare(b.title)
    })
}

export async function createProductDetail(
  input: ProductDetailInput,
  garmentTypeRows: GarmentTypeRow[]
): Promise<ProductDetail> {
  const userId = requireUserId()
  const payload = buildPayload(input, garmentTypeRows)
  const now = new Date().toISOString()
  const product: ProductDetail = {
    id: newId('prod'),
    ...payload,
    created_at: now,
    updated_at: now,
  }
  const products = loadProducts(userId)
  products.unshift(product)
  saveProducts(userId, products)
  return rowToProductDetail(product as unknown as Record<string, unknown>, garmentTypeRows)
}

export async function updateProductDetail(
  id: string,
  input: ProductDetailInput,
  garmentTypeRows: GarmentTypeRow[]
): Promise<ProductDetail> {
  const userId = requireUserId()
  const payload = buildPayload(input, garmentTypeRows)
  const products = loadProducts(userId)
  const idx = products.findIndex((p) => p.id === id)
  if (idx < 0) throw new Error('Product not found.')
  const updated: ProductDetail = {
    ...products[idx],
    ...payload,
    id,
    updated_at: new Date().toISOString(),
  }
  products[idx] = updated
  saveProducts(userId, products)
  return rowToProductDetail(updated as unknown as Record<string, unknown>, garmentTypeRows)
}

export async function updateProductDetailStatus(
  id: string,
  status: ProductStatus,
  garmentTypeRows: GarmentTypeRow[]
): Promise<ProductDetail> {
  const userId = requireUserId()
  const normalized = normalizeProductStatus(status)
  const products = loadProducts(userId)
  const idx = products.findIndex((p) => p.id === id)
  if (idx < 0) throw new Error('Product not found.')
  const updated: ProductDetail = {
    ...products[idx],
    status: normalized,
    updated_at: new Date().toISOString(),
  }
  products[idx] = updated
  saveProducts(userId, products)
  return rowToProductDetail(updated as unknown as Record<string, unknown>, garmentTypeRows)
}

export async function deleteProductDetail(id: string): Promise<void> {
  const userId = requireUserId()
  const products = loadProducts(userId).filter((p) => p.id !== id)
  saveProducts(userId, products)
}
