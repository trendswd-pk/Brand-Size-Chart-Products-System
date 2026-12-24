import { parseCollectionHandles, type ProductDetail } from '@/lib/productDetails'
import { productDownloadFilename, productScopedToColor } from '@/lib/productColorExport'
import type { ProductVariantRow } from '@/lib/productVariants'

const SHOPIFY_EXPORT_VENDOR = 'Trends WD'
const SHOPIFY_EXPORT_PRODUCT_CATEGORY = 'Apparel & Accessories > Clothing'

/** Shopify Standard Product Taxonomy GID for {@link SHOPIFY_EXPORT_PRODUCT_CATEGORY}. */
export const SHOPIFY_PRODUCT_CATEGORY_GID = 'gid://shopify/TaxonomyCategory/aa-1'

/** Shopify product import CSV columns (compatible with standard template). */
const SHOPIFY_CSV_HEADERS = [
  'Handle',
  'Title',
  'Body (HTML)',
  'Vendor',
  'Product Category',
  'Type',
  'Tags',
  'Published',
  'Collection',
  'Option1 Name',
  'Option1 Value',
  'Option2 Name',
  'Option2 Value',
  'Option3 Name',
  'Option3 Value',
  'Variant SKU',
  'Variant Barcode',
  'Variant Grams',
  'Variant Inventory Tracker',
  'Variant Inventory Qty',
  'Variant Inventory Policy',
  'Variant Fulfillment Service',
  'Variant Price',
  'Variant Compare At Price',
  'Variant Requires Shipping',
  'Variant Taxable',
  'Image Src',
  'Gift Card',
  'Status',
] as const

const PRODUCT_LEVEL_COLUMNS = new Set<string>([
  'Title',
  'Body (HTML)',
  'Vendor',
  'Product Category',
  'Type',
  'Tags',
  'Published',
  'Collection',
  'Gift Card',
  'Status',
  'Image Src',
])

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

function slugifyHandlePart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Shopify handle from Details Title + Item Code, e.g. 9792-IG + 9792-IG-S.P.ORZ → 9792-ig-9792-ig-sp-orz */
export function productToShopifyHandle(title: string, itemCode: string): string {
  const parts = [itemCode, title].map(slugifyHandlePart).filter(Boolean)
  if (parts.length === 0) return 'product'
  return parts.join('-')
}

function formatShopifyPrice(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n < 0) return ''
  return (Math.round(n * 100) / 100).toFixed(2)
}

export function formatShopifyExportPrice(value: number | string | null | undefined): string {
  return formatShopifyPrice(value)
}

function formatVariantGrams(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value < 0) return ''
  return String(Math.round(value))
}

function productUsesSizeOption(rows: ProductVariantRow[], sizes: string[]): boolean {
  if (sizes.length > 0) return true
  return rows.some((row) => row.size.trim())
}

export function productHasShopifySizeOption(rows: ProductVariantRow[], sizes: string[]): boolean {
  return productUsesSizeOption(rows, sizes)
}

export const SHOPIFY_PRODUCT_VENDOR = SHOPIFY_EXPORT_VENDOR
export const SHOPIFY_PRODUCT_CREATE_STATUS = 'DRAFT' as const

function buildProductLevelFields(product: ProductDetail, handle: string): Record<string, string> {
  const tags = [product.category, product.stuff].filter(Boolean).join(', ')
  // Shopify CSV accepts one Collection per row; put the first handle on the product row.
  // Extra handles are added as follow-up rows with the same Handle.
  const collections = parseCollectionHandles(product.collection_handles)
  return {
    Handle: handle,
    Title: product.title,
    'Body (HTML)': product.body_html,
    Vendor: SHOPIFY_EXPORT_VENDOR,
    'Product Category': SHOPIFY_EXPORT_PRODUCT_CATEGORY,
    Type: product.product_type.trim(),
    Tags: tags,
    Published: 'TRUE',
    Collection: collections[0] ?? '',
    'Gift Card': 'FALSE',
    Status: 'active',
    'Image Src': '',
  }
}

function buildVariantLevelFields(
  product: ProductDetail,
  variant: ProductVariantRow,
  hasSizeOption: boolean
): Record<string, string> {
  const sale =
    variant.sale_price.trim() !== ''
      ? variant.sale_price
      : product.sale_price !== null
        ? String(product.sale_price)
        : ''
  const retail =
    variant.retail_price.trim() !== ''
      ? variant.retail_price
      : product.retail_price !== null
        ? String(product.retail_price)
        : ''

  return {
    'Option1 Name': 'Color',
    'Option1 Value': variant.color,
    'Option2 Name': hasSizeOption ? 'Size' : '',
    'Option2 Value': hasSizeOption ? variant.size : '',
    'Option3 Name': '',
    'Option3 Value': '',
    'Variant SKU': variant.sku,
    'Variant Barcode': String(variant.barcode ?? '').trim(),
    'Variant Grams': formatVariantGrams(product.variant_grams),
    'Variant Inventory Tracker': 'shopify',
    'Variant Inventory Qty': variant.quantity.trim() !== '' ? variant.quantity.trim() : '0',
    'Variant Inventory Policy': 'deny',
    'Variant Fulfillment Service': 'manual',
    'Variant Price': formatShopifyPrice(sale),
    'Variant Compare At Price': formatShopifyPrice(retail),
    'Variant Requires Shipping': 'TRUE',
    'Variant Taxable': 'FALSE',
  }
}

function buildDefaultVariantFields(product: ProductDetail): Record<string, string> {
  return {
    'Option1 Name': '',
    'Option1 Value': '',
    'Option2 Name': '',
    'Option2 Value': '',
    'Option3 Name': '',
    'Option3 Value': '',
    'Variant SKU': product.item_code,
    'Variant Barcode': '',
    'Variant Grams': formatVariantGrams(product.variant_grams),
    'Variant Inventory Tracker': 'shopify',
    'Variant Inventory Qty': '0',
    'Variant Inventory Policy': 'deny',
    'Variant Fulfillment Service': 'manual',
    'Variant Price': formatShopifyPrice(product.sale_price),
    'Variant Compare At Price': formatShopifyPrice(product.retail_price),
    'Variant Requires Shipping': 'TRUE',
    'Variant Taxable': 'FALSE',
  }
}

function buildCsvRow(values: Record<string, string>): string {
  return SHOPIFY_CSV_HEADERS.map((header) => escapeCsvCell(values[header] ?? '')).join(',')
}

function appendExtraCollectionRows(
  lines: string[],
  handle: string,
  product: ProductDetail
): void {
  const collections = parseCollectionHandles(product.collection_handles)
  for (let i = 1; i < collections.length; i++) {
    lines.push(buildCsvRow({ Handle: handle, Collection: collections[i] ?? '' }))
  }
}

export function productToShopifyCsv(product: ProductDetail): string {
  const handle = productToShopifyHandle(product.title, product.item_code)
  const productFields = buildProductLevelFields(product, handle)
  const variantRows = product.variants_data.rows
  const hasSizeOption = productUsesSizeOption(variantRows, product.variants_data.sizes)

  const lines = [SHOPIFY_CSV_HEADERS.join(',')]

  if (variantRows.length === 0) {
    lines.push(buildCsvRow({ ...productFields, ...buildDefaultVariantFields(product) }))
    appendExtraCollectionRows(lines, handle, product)
    return lines.join('\n')
  }

  variantRows.forEach((variant, index) => {
    const variantFields = buildVariantLevelFields(product, variant, hasSizeOption)
    if (index === 0) {
      lines.push(buildCsvRow({ ...productFields, ...variantFields }))
      return
    }

    const followUpRow: Record<string, string> = { Handle: handle }
    for (const header of SHOPIFY_CSV_HEADERS) {
      if (header === 'Handle') continue
      if (PRODUCT_LEVEL_COLUMNS.has(header)) {
        followUpRow[header] = ''
        continue
      }
      followUpRow[header] = variantFields[header] ?? ''
    }
    lines.push(buildCsvRow(followUpRow))
  })

  appendExtraCollectionRows(lines, handle, product)
  return lines.join('\n')
}

export function productsToShopifyCsv(products: ProductDetail[]): string {
  if (products.length === 0) return ''

  const csvs = products.map((p) => productToShopifyCsv(p))
  const header = csvs[0].split('\n', 1)[0] ?? SHOPIFY_CSV_HEADERS.join(',')

  const outLines: string[] = [header]
  for (const csv of csvs) {
    const lines = csv.split('\n')
    // Drop header for subsequent products to keep one CSV header total.
    for (let i = 1; i < lines.length; i++) outLines.push(lines[i] ?? '')
  }

  return outLines.join('\n')
}

export function downloadProductShopifyCsv(product: ProductDetail, color?: string): void {
  const scoped = color ? productScopedToColor(product, color) : product
  if (!scoped) return
  const csv = `\uFEFF${productToShopifyCsv(scoped)}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = productDownloadFilename(product.title, 'csv', color)
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function downloadProductsShopifyCsv(products: ProductDetail[]): void {
  const csv = `\uFEFF${productsToShopifyCsv(products)}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `shopify-products-export.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
