import type { PosStockItem } from '@/lib/posStock'
import { formatPosStockShopifyStatus } from '@/lib/posStockShopify'

export const POS_STOCK_TABLE_COLUMNS = [
  { key: 'name', label: 'Name', defaultVisible: true, required: true },
  { key: 'brand', label: 'Brand', defaultVisible: true },
  { key: 'sku', label: 'SKU', defaultVisible: true },
  { key: 'barcode', label: 'Barcode', defaultVisible: false },
  { key: 'category', label: 'Category', defaultVisible: false },
  { key: 'product_type', label: 'Type', defaultVisible: false },
  { key: 'size', label: 'Size', defaultVisible: false },
  { key: 'color', label: 'Color', defaultVisible: false },
  { key: 'stuff', label: 'Stuff', defaultVisible: false },
  { key: 'quantity', label: 'Quantity', defaultVisible: true },
  { key: 'shopify_qnt', label: 'Shopify on Hand', defaultVisible: false },
  { key: 'shopify_available', label: 'Shopify Available', defaultVisible: false },
  { key: 'shopify_committed', label: 'Shopify Committed', defaultVisible: true },
  { key: 'net_qty', label: 'Net Qty', defaultVisible: true },
  { key: 'base_price', label: 'Base Price', defaultVisible: false },
  { key: 'discount_percent', label: 'Discount %', defaultVisible: false },
  { key: 'sale_price', label: 'Sale Price', defaultVisible: false },
  { key: 'shopify', label: 'Shopify', defaultVisible: true },
] as const

export const POS_STOCK_COLUMN_PICKER_ROWS_PER_COLUMN = 6

export function getPosStockColumnPickerColumnCount(
  rowsPerColumn = POS_STOCK_COLUMN_PICKER_ROWS_PER_COLUMN
): number {
  return Math.ceil(POS_STOCK_TABLE_COLUMNS.length / rowsPerColumn)
}

export type PosStockColumnKey = (typeof POS_STOCK_TABLE_COLUMNS)[number]['key']

export type PosStockColumnSort = {
  key: PosStockColumnKey
  direction: 'asc' | 'desc'
}

export type PosStockColumnFilters = Partial<Record<PosStockColumnKey, string>>

const NUMERIC_COLUMNS = new Set<PosStockColumnKey>([
  'quantity',
  'shopify_qnt',
  'shopify_available',
  'shopify_committed',
  'net_qty',
  'base_price',
  'discount_percent',
  'sale_price',
])

export function getDefaultVisiblePosStockColumns(): Set<PosStockColumnKey> {
  return new Set(POS_STOCK_TABLE_COLUMNS.filter((column) => column.defaultVisible).map((column) => column.key))
}

export function countHiddenPosStockColumns(visibleColumns: Set<PosStockColumnKey>): number {
  return POS_STOCK_TABLE_COLUMNS.filter((column) => !visibleColumns.has(column.key)).length
}

export function isPosStockNumericColumn(key: PosStockColumnKey): boolean {
  return NUMERIC_COLUMNS.has(key)
}

export function calculatePosStockNetQty(quantity: number, shopifyCommittedQuantity: number | null): number | null {
  if (shopifyCommittedQuantity === null || shopifyCommittedQuantity === undefined) return null
  return quantity - shopifyCommittedQuantity
}

export function getPosStockNetQty(item: PosStockItem): number | null {
  return calculatePosStockNetQty(item.quantity, item.shopify_committed_quantity)
}

export function getPosStockColumnValue(item: PosStockItem, key: PosStockColumnKey): string | number | null {
  switch (key) {
    case 'name':
      return item.name
    case 'sku':
      return item.sku
    case 'barcode':
      return item.barcode
    case 'brand':
      return item.brand
    case 'category':
      return item.category
    case 'product_type':
      return item.product_type
    case 'size':
      return item.size
    case 'color':
      return item.color
    case 'stuff':
      return item.stuff
    case 'quantity':
      return item.quantity
    case 'shopify_qnt':
      return item.shopify_quantity
    case 'shopify_available':
      return item.shopify_available_quantity
    case 'shopify_committed':
      return item.shopify_committed_quantity
    case 'net_qty':
      return getPosStockNetQty(item)
    case 'base_price':
      return item.base_price
    case 'discount_percent':
      return item.discount_percent
    case 'sale_price':
      return item.sale_price
    case 'shopify':
      return formatPosStockShopifyStatus(item.shopify_status).label
    default:
      return null
  }
}

export function posStockColumnFilterMatches(
  item: PosStockItem,
  key: PosStockColumnKey,
  search: string | undefined
): boolean {
  const query = String(search ?? '').trim().toLowerCase()
  if (!query) return true

  const value = getPosStockColumnValue(item, key)
  if (value === null || value === undefined || value === '') return false
  return String(value).toLowerCase().includes(query)
}

export function comparePosStockByColumn(
  a: PosStockItem,
  b: PosStockItem,
  sort: PosStockColumnSort
): number {
  const left = getPosStockColumnValue(a, sort.key)
  const right = getPosStockColumnValue(b, sort.key)

  if (isPosStockNumericColumn(sort.key)) {
    const leftNumber = Number(left ?? 0)
    const rightNumber = Number(right ?? 0)
    if (!Number.isFinite(leftNumber) || !Number.isFinite(rightNumber)) return 0
    return sort.direction === 'asc' ? leftNumber - rightNumber : rightNumber - leftNumber
  }

  const leftText = String(left ?? '').toLowerCase()
  const rightText = String(right ?? '').toLowerCase()
  const compared = leftText.localeCompare(rightText)
  return sort.direction === 'asc' ? compared : -compared
}

export function countActivePosStockColumnFilters(
  columnFilters: PosStockColumnFilters,
  columnSort: PosStockColumnSort | null
): number {
  const filterCount = Object.values(columnFilters).filter((value) => String(value ?? '').trim()).length
  return filterCount + (columnSort ? 1 : 0)
}

export function isPosStockColumnFilterActive(
  key: PosStockColumnKey,
  columnFilters: PosStockColumnFilters,
  columnSort: PosStockColumnSort | null
): boolean {
  return Boolean(String(columnFilters[key] ?? '').trim()) || columnSort?.key === key
}
