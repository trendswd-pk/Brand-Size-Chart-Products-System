import {
  findNamedId,
  getLaamCatalog,
  laamExportOptionsPayload,
  posBrandMatchesLaamBrand,
} from '@/lib/laam/catalog'
import {
  clearUnusedLaamReviewFields,
  formatLaamImageField,
  laamPiecesNeedBottom,
  missingLaamReviewFields,
} from '@/lib/laam/formValidation'
import { mapProductToLaamRows } from '@/lib/laam/mapProduct'
import type {
  LaamAttributeList,
  LaamBrandKey,
  LaamCategory,
  LaamExportFormat,
  LaamExportOptions,
  LaamExportRow,
  LaamNamedId,
} from '@/lib/laam/types'
import {
  formatCollectionHandles,
  normalizeProductStatus,
  PRODUCT_STATUS,
  type ProductDetail,
} from '@/lib/productDetails'
import { normalizeDescriptionData } from '@/lib/productDescriptionHtml'
import { productScopedToColor, titleWithColor, uniqueProductColors } from '@/lib/productColorExport'
import { normalizeProductCategory, normalizeProductVariantsData } from '@/lib/productVariants'
import { normalizeMeasurementProfile, type GarmentTypeRow } from '@/lib/sizeVariants'
import { getSupabaseAdmin } from '@/lib/supabase-server'

const PRODUCT_DETAIL_SELECT =
  'id, title, item_code, stuff, product_type, category, status, discount_percent, sale_price, retail_price, variant_grams, size_chart_id, size_chart_required, collection_handles, body_html, description_data, variants_data, created_at, updated_at'
const PRODUCT_DETAIL_SELECT_WITHOUT_SIZE_CHART_REQUIRED =
  'id, title, item_code, stuff, product_type, category, status, discount_percent, sale_price, retail_price, variant_grams, size_chart_id, collection_handles, body_html, description_data, variants_data, created_at, updated_at'

export const LAAM_PRODUCT_FIELD_KEYS = [
  'Brand',
  'Product Title',
  'Drop',
  'Stores',
  'COD',
  'Category',
  'Bottom Style',
  'Color Type',
  'Color Type Detail',
  'Dupatta Fabrics',
  'Dupatta Fabrics Detail',
  'Lining Attached',
  'Number of Pieces',
  'Product Type',
  'Season',
  'Shirt Fabrics',
  'Shirt Fabrics Detail',
  'Top Fit',
  'Top Style',
  'Trouser Fabrics',
  'Trouser Fabrics Detail',
  'Work Technique',
  'Additional Description',
  'Images',
  'Variant Type',
  'Sizechart',
  'Handling Days',
  'Sell Ahead',
] as const

export const LAAM_VARIANT_FIELD_KEYS = ['Variant Value', 'LAAM SKU', 'Barcode', 'Price'] as const

export type LaamProductFields = Record<(typeof LAAM_PRODUCT_FIELD_KEYS)[number], string>
export type LaamVariantFields = Record<(typeof LAAM_VARIANT_FIELD_KEYS)[number], string> & {
  Color?: string
}

export type LaamColorGroup = {
  color: string
  colorType: string
  colorTypeDetail: string
}

export type LaamFormLists = {
  stores: LaamNamedId[]
  sizecharts: LaamNamedId[]
  cod: LaamNamedId[]
  sizes: LaamNamedId[]
  bottomStyle: LaamNamedId[]
  colorType: LaamNamedId[]
  colorTypeDetails: Record<string, LaamNamedId[]>
  dupattaFabrics: LaamNamedId[]
  dupattaFabricDetails: Record<string, LaamNamedId[]>
  liningAttached: LaamNamedId[]
  numberOfPieces: LaamNamedId[]
  productTypes: LaamNamedId[]
  seasons: LaamNamedId[]
  shirtFabrics: LaamNamedId[]
  shirtFabricDetails: Record<string, LaamNamedId[]>
  topFit: LaamNamedId[]
  topStyle: LaamNamedId[]
  trouserFabrics: LaamNamedId[]
  trouserFabricDetails: Record<string, LaamNamedId[]>
  workTechnique: LaamNamedId[]
  hasLining: boolean
}

export type LaamMappedExport = {
  rows: LaamExportRow[]
  exportedTitles: string[]
  exportedProducts: number
  skippedCategory: number
  skippedBrand: number
  skippedMissing: number
}

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
}

function isCategory(value: unknown): value is LaamCategory {
  return value === 'Women' || value === 'Kids'
}

function isBrand(value: unknown): value is LaamBrandKey {
  return value === 'shaposh' || value === 'subrang'
}

function isFormat(value: unknown): value is LaamExportFormat {
  return value === 'xlsx' || value === 'csv'
}

function rowToProductDetail(row: Record<string, unknown>, garmentTypeRows: GarmentTypeRow[]): ProductDetail {
  const discount = row.discount_percent
  const sale = row.sale_price
  const retail = row.retail_price
  const grams = row.variant_grams
  const sizeChartId = parseOptionalText(row.size_chart_id)
  return {
    id: String(row.id ?? ''),
    title: parseOptionalText(row.title),
    item_code: parseOptionalText(row.item_code),
    stuff: parseOptionalText(row.stuff),
    product_type: parseOptionalText(row.product_type),
    category: parseOptionalText(row.category),
    status: normalizeProductStatus(row.status ?? PRODUCT_STATUS.pending),
    discount_percent: discount === null || discount === undefined || discount === '' ? null : Number(discount),
    sale_price: sale === null || sale === undefined || sale === '' ? null : Number(sale),
    retail_price: retail === null || retail === undefined || retail === '' ? null : Number(retail),
    variant_grams: grams === null || grams === undefined || grams === '' ? null : Number(grams),
    size_chart_id: sizeChartId || null,
    size_chart_required: row.size_chart_required === false ? false : true,
    collection_handles: formatCollectionHandles(row.collection_handles),
    body_html: String(row.body_html ?? ''),
    description_data: normalizeDescriptionData(row.description_data, garmentTypeRows),
    variants_data: normalizeProductVariantsData(row.variants_data),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

async function loadGarmentTypeRows(): Promise<GarmentTypeRow[]> {
  const { data } = await getSupabaseAdmin()
    .from('garment_types')
    .select('id, label, slug, measurement_profile, sort_order, created_at')
    .order('sort_order', { ascending: true })
  return (data ?? []).map((item) => {
    const rec = item as Record<string, unknown>
    return {
      id: String(rec.id ?? ''),
      label: String(rec.label ?? '').trim(),
      slug: String(rec.slug ?? '').trim(),
      measurement_profile: normalizeMeasurementProfile(rec.measurement_profile),
      sort_order: Number(rec.sort_order) || 0,
      created_at: String(rec.created_at ?? ''),
    }
  })
}

async function loadProductsByIds(ids: string[]): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = []
  const admin = getSupabaseAdmin()
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80)
    const first = await admin.from('product_details').select(PRODUCT_DETAIL_SELECT).in('id', chunk)
    if (!first.error) {
      rows.push(...((first.data ?? []) as Record<string, unknown>[]))
      continue
    }
    if (!String(first.error.message).toLowerCase().includes('size_chart_required')) {
      throw new Error(first.error.message)
    }
    const second = await admin.from('product_details').select(PRODUCT_DETAIL_SELECT_WITHOUT_SIZE_CHART_REQUIRED).in('id', chunk)
    if (second.error) throw new Error(second.error.message)
    rows.push(...((second.data ?? []) as Record<string, unknown>[]))
  }
  return rows
}

async function loadPosBrandsByName(names: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))]
  const brands = new Map<string, string>()
  const admin = getSupabaseAdmin()
  for (let i = 0; i < unique.length; i += 80) {
    const chunk = unique.slice(i, i + 80)
    const { data, error } = await admin.from('pos_stock').select('name, brand').in('name', chunk)
    if (error) throw new Error(error.message)
    for (const row of data ?? []) {
      const rec = row as Record<string, unknown>
      const name = parseOptionalText(rec.name)
      const brand = parseOptionalText(rec.brand)
      if (!name || !brand) continue
      const key = name.toLowerCase()
      if (!brands.has(key)) brands.set(key, brand)
    }
  }
  return brands
}

function attributeOptions(attribute: LaamAttributeList | undefined): LaamNamedId[] {
  return attribute?.options ?? []
}

function attributeDetails(attribute: LaamAttributeList | undefined): Record<string, LaamNamedId[]> {
  return attribute?.details ?? {}
}

export function laamFormLists(category: LaamCategory, brand: LaamBrandKey): LaamFormLists {
  const catalog = getLaamCatalog(category)
  const attrs = catalog.attributes
  return {
    stores: catalog.stores[brand],
    sizecharts: catalog.sizecharts,
    cod: catalog.cod,
    sizes: category === 'Kids' ? catalog.kidsSizeValues : catalog.sizeValues,
    bottomStyle: attributeOptions(attrs.bottomStyle),
    colorType: attributeOptions(attrs.colorType),
    colorTypeDetails: attributeDetails(attrs.colorType),
    dupattaFabrics: attributeOptions(attrs.dupattaFabrics),
    dupattaFabricDetails: attributeDetails(attrs.dupattaFabrics),
    liningAttached: attributeOptions(attrs.liningAttached),
    numberOfPieces: attributeOptions(attrs.numberOfPieces),
    productTypes: attributeOptions(attrs.productType),
    seasons: attributeOptions(attrs.season),
    shirtFabrics: attributeOptions(attrs.shirtFabrics),
    shirtFabricDetails: attributeDetails(attrs.shirtFabrics),
    topFit: attributeOptions(attrs.topFit),
    topStyle: attributeOptions(attrs.topStyle),
    trouserFabrics: attributeOptions(attrs.trouserFabrics),
    trouserFabricDetails: attributeDetails(attrs.trouserFabrics),
    workTechnique: attributeOptions(attrs.workTechnique),
    hasLining: Boolean(attrs.liningAttached),
  }
}

export function parseLaamExportOptions(body: Record<string, unknown>, requireFormat: boolean): LaamExportOptions | string {
  if (!isCategory(body.category)) return 'Select Women or Kids.'
  if (!isBrand(body.brand)) return 'Select SHAPOSH or SUBRANG.'
  const format = isFormat(body.format) ? body.format : requireFormat ? null : 'xlsx'
  if (!format) return 'Select Excel or CSV.'
  const catalog = getLaamCatalog(body.category)
  const payload = laamExportOptionsPayload(body.category, body.brand)
  const store = parseOptionalText(body.store) || payload.defaults.store
  const sizechart = parseOptionalText(body.sizechart) || payload.defaults.sizechart
  const cod = parseOptionalText(body.cod) || payload.defaults.cod
  const season = parseOptionalText(body.season) || payload.defaults.season
  const productType = parseOptionalText(body.productType) || payload.defaults.productType
  const handlingDays = parseOptionalText(body.handlingDays) || payload.defaults.handlingDays
  const sellAhead = parseOptionalText(body.sellAhead) || payload.defaults.sellAhead

  if (!findNamedId(catalog.stores[body.brand], store)) return 'Select a store from the Laam template list.'
  if (!findNamedId(catalog.sizecharts, sizechart)) return 'Select a size chart from the Laam template list.'
  if (!findNamedId(catalog.cod, cod)) return 'Select Yes or No for COD.'
  if (!findNamedId(catalog.attributes.season.options, season)) return 'Select a season from the Laam template list.'
  if (!findNamedId(catalog.attributes.productType.options, productType)) {
    return 'Select a product type from the Laam template list.'
  }
  if (!/^\d+(\.\d+)?$/.test(handlingDays)) return 'Handling Days must be a number.'
  if (!/^\d+(\.\d+)?$/.test(sellAhead)) return 'Sell Ahead must be a number.'

  return {
    category: body.category,
    brand: body.brand,
    format,
    store,
    sizechart,
    cod,
    season,
    productType,
    handlingDays,
    sellAhead,
  }
}

export function parseLaamExportIds(body: Record<string, unknown>): string[] | string {
  const ids = Array.isArray(body.ids)
    ? [...new Set(body.ids.map((id) => String(id ?? '').trim()).filter(Boolean))]
    : []
  if (ids.length === 0) return 'Select at least one product to export.'
  if (ids.length > 400) return 'Export up to 400 products at a time.'
  return ids
}

export async function buildMappedLaamExport(
  ids: string[],
  options: LaamExportOptions,
  colorFilter: string
): Promise<LaamMappedExport> {
  const garmentTypeRows = await loadGarmentTypeRows()
  const rawRows = await loadProductsByIds(ids)
  const byId = new Map(rawRows.map((row) => [String(row.id ?? ''), row]))
  const ordered = ids.map((id) => byId.get(id)).filter((row): row is Record<string, unknown> => Boolean(row))
  const products = ordered.map((row) => rowToProductDetail(row, garmentTypeRows))
  const posBrands = await loadPosBrandsByName(products.map((product) => product.item_code))

  const rows: LaamExportRow[] = []
  const exportedTitles: string[] = []
  let exportedProducts = 0
  let skippedCategory = 0
  let skippedBrand = 0
  let skippedMissing = 0

  for (const product of products) {
    const category = normalizeProductCategory(product.category)
    if (category !== options.category) {
      skippedCategory += 1
      continue
    }
    const posBrand = posBrands.get(product.item_code.toLowerCase()) ?? ''
    if (!posBrandMatchesLaamBrand(posBrand, options.brand)) {
      skippedBrand += 1
      continue
    }
    const colors = uniqueProductColors(product)
    const scopedProducts =
      colorFilter
        ? [productScopedToColor(product, colorFilter)]
        : colors.length > 1
          ? colors.map((color) => productScopedToColor(product, color))
          : [product]
    if (scopedProducts.some((item) => !item)) {
      skippedMissing += 1
      continue
    }
    for (const scoped of scopedProducts) {
      if (scoped) rows.push(...mapProductToLaamRows(scoped, options))
    }
    exportedTitles.push(product.title)
    exportedProducts += 1
  }

  skippedMissing += ids.length - products.length
  return { rows, exportedTitles, exportedProducts, skippedCategory, skippedBrand, skippedMissing }
}

function pickFields(source: Record<string, unknown>, keys: readonly string[]): Record<string, string> {
  const next: Record<string, string> = {}
  for (const key of keys) {
    if (!(key in source)) continue
    next[key] = String(source[key] ?? '').trim()
  }
  return next
}

function listHasName(list: LaamNamedId[], value: string): boolean {
  return Boolean(findNamedId(list, value))
}

function validateChoice(label: string, value: string, list: LaamNamedId[], required: boolean): string | null {
  if (!value) return required ? `${label} is required.` : null
  if (!listHasName(list, value)) return `${label} must be selected from the Laam list.`
  return null
}

function validateDetail(
  label: string,
  parent: string,
  detail: string,
  details: Record<string, LaamNamedId[]>
): string | null {
  if (!detail) return null
  if (!parent) return `${label} needs its fabric or color selected first.`
  const list = details[parent] ?? []
  if (list.length === 0) return `${label} is not used for ${parent}.`
  if (!listHasName(list, detail)) return `${label} must be selected from the Laam list.`
  return null
}

export function productFieldsFromRow(row: LaamExportRow, hasLining: boolean): LaamProductFields {
  const fields = {} as LaamProductFields
  for (const key of LAAM_PRODUCT_FIELD_KEYS) {
    if (key === 'Lining Attached' && !hasLining) {
      fields[key] = ''
      continue
    }
    fields[key] = String(row[key] ?? '').trim()
  }
  return fields
}

export function variantFieldsFromRows(rows: LaamExportRow[]): LaamVariantFields[] {
  return rows.map((row) => ({
    Color: String(row.Color ?? '').trim(),
    'Variant Value': String(row['Variant Value'] ?? '').trim(),
    'LAAM SKU': String(row['LAAM SKU'] ?? '').trim(),
    Barcode: String(row.Barcode ?? '').trim(),
    Price: String(row.Price ?? '').trim(),
  }))
}

export function colorGroupsFromRows(rows: LaamExportRow[]): LaamColorGroup[] {
  const seen = new Set<string>()
  const groups: LaamColorGroup[] = []
  for (const row of rows) {
    const color = String(row.Color ?? '').trim()
    if (!color) continue
    const key = color.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    groups.push({
      color,
      colorType: String(row['Color Type'] ?? '').trim(),
      colorTypeDetail: String(row['Color Type Detail'] ?? '').trim(),
    })
  }
  return groups
}

function parseColorGroups(value: unknown, rows: LaamExportRow[]): LaamColorGroup[] {
  if (!Array.isArray(value)) return colorGroupsFromRows(rows)
  const groups = value
    .map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null
      const row = item as Record<string, unknown>
      const color = String(row.color ?? '').trim()
      if (!color) return null
      return {
        color,
        colorType: String(row.colorType ?? '').trim(),
        colorTypeDetail: String(row.colorTypeDetail ?? '').trim(),
      }
    })
    .filter((item): item is LaamColorGroup => Boolean(item))
  return groups.length > 0 ? groups : colorGroupsFromRows(rows)
}

export function applyLaamFormOverrides(
  rows: LaamExportRow[],
  fieldsRaw: unknown,
  variantsRaw: unknown,
  options: LaamExportOptions,
  colorsRaw?: unknown
): LaamExportRow[] | string {
  if (!fieldsRaw || typeof fieldsRaw !== 'object' || Array.isArray(fieldsRaw)) {
    return 'Laam form fields are missing.'
  }
  if (!Array.isArray(variantsRaw)) return 'Laam variant rows are missing.'
  if (variantsRaw.length !== rows.length) return 'Laam variant rows do not match this product.'

  const lists = laamFormLists(options.category, options.brand)
  const fields = clearUnusedLaamReviewFields(
    pickFields(fieldsRaw as Record<string, unknown>, LAAM_PRODUCT_FIELD_KEYS),
    lists
  )
  fields.Images = formatLaamImageField(fields.Images ?? '')
  const variants = variantsRaw.map((item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? pickFields(item as Record<string, unknown>, LAAM_VARIANT_FIELD_KEYS)
      : {}
  )
  const colorGroups = parseColorGroups(colorsRaw, rows)
  const multiColor = colorGroups.length > 1
  const needBottom = laamPiecesNeedBottom(fields['Number of Pieces'] ?? '')

  const checks = [
    validateChoice('Store', fields.Stores ?? '', lists.stores, true),
    validateChoice('COD', fields.COD ?? '', lists.cod, true),
    validateChoice('Bottom Style', fields['Bottom Style'] ?? '', lists.bottomStyle, needBottom),
    multiColor ? null : validateChoice('Color Type', fields['Color Type'] ?? '', lists.colorType, false),
    multiColor
      ? null
      : validateDetail('Color Type Detail', fields['Color Type'] ?? '', fields['Color Type Detail'] ?? '', lists.colorTypeDetails),
    validateChoice('Dupatta Fabrics', fields['Dupatta Fabrics'] ?? '', lists.dupattaFabrics, false),
    validateDetail(
      'Dupatta Fabrics Detail',
      fields['Dupatta Fabrics'] ?? '',
      fields['Dupatta Fabrics Detail'] ?? '',
      lists.dupattaFabricDetails
    ),
    lists.hasLining
      ? validateChoice('Lining Attached', fields['Lining Attached'] ?? '', lists.liningAttached, false)
      : null,
    validateChoice('Number of Pieces', fields['Number of Pieces'] ?? '', lists.numberOfPieces, false),
    validateChoice('Product Type', fields['Product Type'] ?? '', lists.productTypes, true),
    validateChoice('Season', fields.Season ?? '', lists.seasons, true),
    validateChoice('Shirt Fabrics', fields['Shirt Fabrics'] ?? '', lists.shirtFabrics, false),
    validateDetail(
      'Shirt Fabrics Detail',
      fields['Shirt Fabrics'] ?? '',
      fields['Shirt Fabrics Detail'] ?? '',
      lists.shirtFabricDetails
    ),
    validateChoice('Top Fit', fields['Top Fit'] ?? '', lists.topFit, true),
    validateChoice('Top Style', fields['Top Style'] ?? '', lists.topStyle, false),
    validateChoice('Trouser Fabrics', fields['Trouser Fabrics'] ?? '', lists.trouserFabrics, needBottom),
    validateDetail(
      'Trouser Fabrics Detail',
      fields['Trouser Fabrics'] ?? '',
      fields['Trouser Fabrics Detail'] ?? '',
      lists.trouserFabricDetails
    ),
    validateChoice('Work Technique', fields['Work Technique'] ?? '', lists.workTechnique, true),
    validateChoice('Size chart', fields.Sizechart ?? '', lists.sizecharts, true),
  ]
  const firstError = checks.find((item) => item)
  if (firstError) return firstError

  const missing = missingLaamReviewFields({
    fields: {
      ...fields,
      Stores: fields.Stores || options.store,
      Sizechart: fields.Sizechart || options.sizechart,
      COD: fields.COD || options.cod,
      Season: fields.Season || options.season,
      'Product Type': fields['Product Type'] || options.productType,
      'Handling Days': fields['Handling Days'] || options.handlingDays,
      'Sell Ahead': fields['Sell Ahead'] || options.sellAhead,
    },
    variants: variants.map((variant) => ({
      'Variant Value': variant['Variant Value'] ?? '',
      'LAAM SKU': variant['LAAM SKU'] ?? '',
      Barcode: variant.Barcode ?? '',
      Price: variant.Price ?? '',
    })),
    colors: colorGroups,
    lists,
    store: fields.Stores || options.store,
    sizechart: fields.Sizechart || options.sizechart,
    cod: fields.COD || options.cod,
    season: fields.Season || options.season,
    productType: fields['Product Type'] || options.productType,
    handlingDays: fields['Handling Days'] || options.handlingDays,
    sellAhead: fields['Sell Ahead'] || options.sellAhead,
  })
  if (missing.length > 0) return `${missing[0].label} is required.`

  const catalog = getLaamCatalog(options.category)
  const nextRows: LaamExportRow[] = []
  for (let index = 0; index < rows.length; index += 1) {
    const variant = variants[index]
    const size = variant['Variant Value'] ?? ''
    if (!size || !listHasName(lists.sizes, size)) {
      return `Variant Value for row ${index + 1} must be selected from the Laam size list.`
    }
    if (!(variant['LAAM SKU'] ?? '').trim()) {
      return `LAAM SKU for row ${index + 1} is required.`
    }
    if (!(variant.Barcode ?? '').trim()) {
      return `Barcode for row ${index + 1} is required.`
    }
    if (!/^\d+(\.\d+)?$/.test(variant.Price ?? '')) {
      return `Price for row ${index + 1} must be a number.`
    }
    const color = String(rows[index].Color ?? '').trim()
    const group = colorGroups.find((item) => item.color.toLowerCase() === color.toLowerCase())
    if (multiColor) {
      const colorType = group?.colorType ?? ''
      const colorTypeDetail = group?.colorTypeDetail ?? ''
      const colorError =
        validateChoice(`Color Type for ${color || `row ${index + 1}`}`, colorType, lists.colorType, true) ||
        validateDetail(
          `Color Type Detail for ${color || `row ${index + 1}`}`,
          colorType,
          colorTypeDetail,
          lists.colorTypeDetails
        )
      if (colorError) return colorError
    }
    nextRows.push({
      ...rows[index],
      ...fields,
      Brand: rows[index].Brand,
      Category: catalog.categoryName,
      Color: color,
      'Product Title': multiColor && color ? titleWithColor(fields['Product Title'] ?? '', color) : fields['Product Title'] ?? '',
      'Color Type': multiColor ? group?.colorType ?? rows[index]['Color Type'] ?? '' : fields['Color Type'] ?? '',
      'Color Type Detail': multiColor
        ? group?.colorTypeDetail ?? rows[index]['Color Type Detail'] ?? ''
        : fields['Color Type Detail'] ?? '',
      'Variant Type': options.category === 'Kids' ? 'Kids Size' : 'Size',
      'Variant Value': size,
      'LAAM SKU': variant['LAAM SKU'] ?? '',
      Barcode: variant.Barcode ?? '',
      Price: variant.Price ?? '',
    })
  }
  return nextRows
}
