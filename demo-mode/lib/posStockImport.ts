import type { PosStockInput } from './posStock'

export const POS_STOCK_IMPORT_HEADERS = [
  'Name',
  'SKU',
  'Barcode',
  'Brand',
  'Category',
  'Type',
  'Size',
  'Color',
  'Stuff',
  'Quantity',
  'Base Price',
  'Discount %',
  'Sale Price',
] as const

export type PosStockImportFieldKey = keyof PosStockInput

export type PosStockColumnMapping = Record<PosStockImportFieldKey, number | null>

export type PosStockImportField = {
  key: PosStockImportFieldKey
  label: string
  required?: boolean
  aliases: string[]
}

export const POS_STOCK_IMPORT_FIELDS: PosStockImportField[] = [
  { key: 'name', label: 'Name', required: true, aliases: ['name', 'product_name', 'title', 'item_name', 'product'] },
  { key: 'sku', label: 'SKU', aliases: ['sku', 'item_code', 'code', 'variant_sku'] },
  { key: 'barcode', label: 'Barcode', aliases: ['barcode', 'bar_code', 'ean', 'upc'] },
  { key: 'brand', label: 'Brand', aliases: ['brand', 'brands', 'vendor', 'manufacturer'] },
  { key: 'category', label: 'Category', aliases: ['category', 'product_category'] },
  { key: 'product_type', label: 'Type', aliases: ['type', 'product_type', 'garment_type'] },
  { key: 'size', label: 'Size', aliases: ['size', 'variant_size'] },
  { key: 'color', label: 'Color', aliases: ['color', 'colour', 'variant_color'] },
  { key: 'stuff', label: 'Stuff', aliases: ['stuff', 'fabric', 'material'] },
  {
    key: 'quantity',
    label: 'Quantity',
    // Prefer "Quantity on Hand" (common POS export) over generic qty/stock columns.
    aliases: [
      'quantity_on_hand',
      'qty_on_hand',
      'on_hand_qty',
      'on_hand_quantity',
      'onhand',
      'on_hand',
      'quantity',
      'qty',
      'stock',
      'inventory',
      'variant_inventory_qty',
    ],
  },
  { key: 'base_price', label: 'Base Price', aliases: ['base_price', 'baseprice', 'retail_price', 'price', 'mrp'] },
  {
    key: 'discount_percent',
    label: 'Discount %',
    aliases: ['discount', 'discount_percent', 'discount_percentage', 'discount_pct'],
  },
  { key: 'sale_price', label: 'Sale Price', aliases: ['sale_price', 'saleprice', 'selling_price', 'variant_price'] },
]

export type PosStockImportSheet = {
  headers: string[]
  dataRows: string[][]
}

export type PosStockImportResult = {
  rows: PosStockInput[]
  errors: string[]
}

export function emptyPosStockColumnMapping(): PosStockColumnMapping {
  return {
    name: null,
    sku: null,
    barcode: null,
    brand: null,
    category: null,
    product_type: null,
    size: null,
    color: null,
    stuff: null,
    quantity: null,
    base_price: null,
    discount_percent: null,
    sale_price: null,
  }
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/%/g, '')
    .replace(/[\s_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"'
        i++
      } else if (char === '"') {
        inQuotes = false
      } else {
        field += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\r') {
      continue
    } else if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((cells) => cells.some((cell) => cell.trim()))
}

function isRowEmpty(cells: string[]): boolean {
  return cells.every((cell) => !cell.trim())
}

function scoreHeaderMatch(header: string, field: PosStockImportField): number {
  const normalized = normalizeHeader(header)
  if (!normalized) return 0

  const aliases = [normalizeHeader(field.label), ...field.aliases.map(normalizeHeader)]
  const exactAliasIndex = aliases.findIndex((alias) => alias === normalized)
  if (exactAliasIndex >= 0) {
    // Earlier aliases in the list are preferred (e.g. quantity_on_hand before quantity).
    return 100 + Math.max(0, 20 - exactAliasIndex)
  }

  let best = 0
  for (let i = 0; i < aliases.length; i++) {
    const alias = aliases[i]
    if (!alias) continue
    // Prefer stronger / earlier aliases on partial matches too.
    const priorityBoost = Math.max(0, 10 - i)
    if (normalized.includes(alias) && alias.length >= 3) {
      best = Math.max(best, 70 + priorityBoost)
    }
    if (alias.includes(normalized) && normalized.length >= 3) {
      best = Math.max(best, 55 + priorityBoost)
    }
  }
  return best
}

export function guessPosStockColumnMapping(headers: string[]): PosStockColumnMapping {
  const mapping = emptyPosStockColumnMapping()
  const used = new Set<number>()

  for (const field of POS_STOCK_IMPORT_FIELDS) {
    let bestIndex: number | null = null
    let bestScore = 0

    headers.forEach((header, index) => {
      if (used.has(index)) return
      const score = scoreHeaderMatch(header, field)
      if (score > bestScore) {
        bestScore = score
        bestIndex = index
      }
    })

    if (bestIndex !== null && bestScore >= 55) {
      mapping[field.key] = bestIndex
      used.add(bestIndex)
    }
  }

  return mapping
}

export function parsePosStockCsvSheet(text: string): { sheet: PosStockImportSheet | null; errors: string[] } {
  const table = parseCsv(text.replace(/^\uFEFF/, ''))
  if (table.length === 0) {
    return { sheet: null, errors: ['CSV file is empty.'] }
  }

  const headers = table[0].map((cell) => cell.trim())
  const dataRows = table.slice(1).filter((cells) => !isRowEmpty(cells))

  if (headers.every((header) => !header)) {
    return { sheet: null, errors: ['CSV header row is missing or empty.'] }
  }

  if (dataRows.length === 0) {
    return { sheet: null, errors: ['No data rows found in CSV.'] }
  }

  return { sheet: { headers, dataRows }, errors: [] }
}

function rowToInput(cells: string[], mapping: PosStockColumnMapping): PosStockInput {
  const input: PosStockInput = {
    name: '',
    sku: '',
    barcode: '',
    brand: '',
    category: '',
    product_type: '',
    size: '',
    color: '',
    stuff: '',
    quantity: '0',
    base_price: '',
    discount_percent: '',
    sale_price: '',
  }

  for (const field of POS_STOCK_IMPORT_FIELDS) {
    const index = mapping[field.key]
    if (index === null || index === undefined) continue
    input[field.key] = String(cells[index] ?? '').trim()
  }

  return input
}

export function buildPosStockRowsFromMapping(
  dataRows: string[][],
  mapping: PosStockColumnMapping
): PosStockImportResult {
  if (mapping.name === null) {
    return { rows: [], errors: ['Name column must be mapped before import.'] }
  }

  const rows: PosStockInput[] = []
  const errors: string[] = []

  dataRows.forEach((cells, index) => {
    const rowNumber = index + 2
    const input = rowToInput(cells, mapping)
    if (!input.name?.trim()) {
      errors.push(`Row ${rowNumber}: Name is empty.`)
      return
    }
    rows.push(input)
  })

  if (rows.length === 0 && errors.length === 0) {
    errors.push('No valid rows found to import.')
  }

  return { rows, errors }
}

export async function readPosStockImportSheet(file: File): Promise<{
  sheet: PosStockImportSheet | null
  errors: string[]
}> {
  const name = file.name.toLowerCase()
  if (!name.endsWith('.csv')) {
    return { sheet: null, errors: ['Only .csv files are supported.'] }
  }
  const text = await file.text()
  return parsePosStockCsvSheet(text)
}
