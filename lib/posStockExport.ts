import type { PosStockItem } from '@/lib/posStock'
import { POS_STOCK_IMPORT_HEADERS } from '@/lib/posStockImport'

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

function formatOptionalNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return ''
  return String(value)
}

function posStockItemToRow(item: PosStockItem): string[] {
  return [
    item.name,
    item.sku,
    item.barcode,
    item.brand,
    item.category,
    item.product_type,
    item.size,
    item.color,
    item.stuff,
    String(item.quantity),
    formatOptionalNumber(item.base_price),
    formatOptionalNumber(item.discount_percent),
    formatOptionalNumber(item.sale_price),
  ]
}

export function posStockToCsv(items: PosStockItem[]): string {
  const lines = [POS_STOCK_IMPORT_HEADERS.join(',')]
  for (const item of items) {
    lines.push(posStockItemToRow(item).map(escapeCsvCell).join(','))
  }
  return lines.join('\n')
}

export function downloadPosStockCsv(items: PosStockItem[], filename: string): void {
  if (items.length === 0) return
  const csv = `\uFEFF${posStockToCsv(items)}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
