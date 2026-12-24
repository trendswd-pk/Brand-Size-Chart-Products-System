import { findNamedId, getLaamCatalog, laamBrandFromKey } from '@/lib/laam/catalog'
import type { LaamAttributeList, LaamCatalog, LaamExportOptions, LaamExportRow, LaamNamedId } from '@/lib/laam/types'
import type { ProductDetail } from '@/lib/productDetails'
import type { ProductVariantRow } from '@/lib/productVariants'

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function includesPhrase(haystack: string, needle: string): boolean {
  const left = ` ${normalizeText(haystack)} `
  const right = ` ${normalizeText(needle)} `
  return right.trim().length > 1 && left.includes(right)
}

function longestMatch(text: string, options: LaamNamedId[]): LaamNamedId | null {
  let best: LaamNamedId | null = null
  for (const option of options) {
    if (!includesPhrase(text, option.name)) continue
    if (!best || option.name.length > best.name.length) best = option
  }
  return best
}

function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

function pieceCount(productType: string): number | null {
  const match = productType.match(/(\d+)\s*(pcs|pc|piece)/i)
  if (!match) return null
  const count = Number(match[1])
  return Number.isFinite(count) ? count : null
}

function mapNumberOfPieces(product: ProductDetail, options: LaamNamedId[]): string {
  const selected = new Set(product.description_data.selected_garment_types.map((slug) => slug.toLowerCase()))
  const hasDupatta = selected.has('dupatta')
  const hasBottom = ['trouser', 'shalwar', 'gharara', 'sharara', 'lehanga', 'palazzo', 'cegarette_pent', 'kristen_palazzo'].some(
    (slug) => selected.has(slug)
  )
  const count = pieceCount(product.product_type) ?? (hasDupatta && hasBottom ? 3 : hasBottom || hasDupatta ? 2 : 3)
  const preferred =
    count >= 3 && hasDupatta
      ? '3 Piece - Top + Bottom + Dupatta'
      : count === 2 && hasDupatta && !hasBottom
        ? '2 Piece - Top & Dupatta'
        : count === 2
          ? '2 Piece - Top & Bottom'
          : '3 Piece - Top + Bottom + Dupatta'
  return findNamedId(options, preferred)?.name ?? preferred
}

function mapBottomStyle(product: ProductDetail, options: LaamNamedId[]): string {
  const selected = product.description_data.selected_garment_types.map((slug) => slug.toLowerCase())
  const map: Array<[string, string]> = [
    ['gharara', 'Gharara'],
    ['sharara', 'Sharara'],
    ['lehanga', 'Lehnga'],
    ['palazzo', 'Plazzo'],
    ['kristen_palazzo', 'Plazzo'],
    ['cegarette_pent', 'Cigarette Pants'],
    ['shalwar', 'Shalwar'],
    ['trouser', 'Straight Trouser'],
  ]
  for (const [slug, label] of map) {
    if (selected.includes(slug) && findNamedId(options, label)) return label
  }
  return ''
}

function mapTopStyle(styleSet: string, options: LaamNamedId[]): string {
  const key = normalizeText(styleSet)
  const guesses: Array<[string, string]> = [
    ['kaftan', 'Kaftan Kurta'],
    ['anarkali', 'Anarkali Kurta'],
    ['peplum', 'Peplum Kurta'],
    ['short', 'Short Kurta'],
    ['kurti', 'Straight Kurta'],
    ['frock', 'Long Kurta'],
    ['maxi', 'Long Kurta'],
  ]
  for (const [token, label] of guesses) {
    if (key.includes(token) && findNamedId(options, label)) return label
  }
  return findNamedId(options, 'Straight Kurta')?.name ?? ''
}

function mapFabric(material: string, attribute: LaamAttributeList): { fabric: string; detail: string } {
  if (!material.trim()) return { fabric: '', detail: '' }

  let detailParent: LaamNamedId | null = null
  let detailMatch: LaamNamedId | null = null
  for (const parent of attribute.options) {
    const matched = longestMatch(material, attribute.details?.[parent.name] ?? [])
    if (!matched) continue
    if (!detailMatch || matched.name.length > detailMatch.name.length) {
      detailMatch = matched
      detailParent = parent
    }
  }

  const fabricMatch = longestMatch(material, attribute.options)
  if (detailMatch && detailParent && (!fabricMatch || detailMatch.name.length >= fabricMatch.name.length)) {
    return { fabric: detailParent.name, detail: detailMatch.name }
  }
  if (!fabricMatch) return { fabric: '', detail: '' }
  const detail = longestMatch(material, attribute.details?.[fabricMatch.name] ?? [])
  return { fabric: fabricMatch.name, detail: detail?.name ?? '' }
}

function mapFabricWithFallback(
  primary: string,
  fallback: string,
  attribute: LaamAttributeList
): { fabric: string; detail: string } {
  const fromPrimary = mapFabric(primary, attribute)
  if (fromPrimary.fabric) return fromPrimary
  return mapFabric(fallback, attribute)
}

function mapColor(color: string, attribute: LaamAttributeList): { type: string; detail: string } {
  const raw = color.trim()
  if (!raw) return { type: '', detail: '' }
  const aliases: Record<string, string> = {
    mehroon: 'Maroon',
    maroon: 'Maroon',
    zinc: 'Zinc Grey',
    mustard: 'Mustard',
    olive: 'Olive Green',
  }
  const alias = aliases[normalizeText(raw)] ?? raw

  for (const parent of attribute.options) {
    const details = attribute.details?.[parent.name] ?? []
    const exactDetail = findNamedId(details, alias) ?? findNamedId(details, raw)
    if (exactDetail) return { type: parent.name, detail: exactDetail.name }
  }
  const parentExact = findNamedId(attribute.options, raw)
  if (parentExact) return { type: parentExact.name, detail: '' }

  for (const parent of attribute.options) {
    const details = attribute.details?.[parent.name] ?? []
    const partial = longestMatch(alias, details) ?? longestMatch(raw, details)
    if (partial) return { type: parent.name, detail: partial.name }
  }

  const familyGuess: Array<[string, string]> = [
    ['mustard', 'Yellow'],
    ['gold', 'Yellow'],
    ['mehroon', 'Red'],
    ['maroon', 'Red'],
    ['fuchsia', 'Pink'],
    ['peach', 'Orange'],
    ['olive', 'Green'],
    ['navy', 'Blue'],
    ['ivory', 'White'],
    ['cream', 'White'],
    ['beige', 'Brown'],
    ['skin', 'White'],
    ['zinc', 'Grey'],
  ]
  const key = normalizeText(raw)
  for (const [token, parent] of familyGuess) {
    if (key.includes(token) && findNamedId(attribute.options, parent)) {
      return { type: parent, detail: '' }
    }
  }
  return { type: findNamedId(attribute.options, 'Multi')?.name ?? '', detail: '' }
}

function mapWorkTechnique(product: ProductDetail, options: LaamNamedId[]): string {
  const text = [
    product.stuff,
    product.description_data.garment_materials.shirt,
    product.description_data.garment_materials.trouser,
    product.description_data.garment_materials.shalwar,
    product.description_data.garment_materials.dupatta,
    product.body_html,
  ]
    .filter(Boolean)
    .join(' ')
  const guesses: Array<[string, string]> = [
    ['zardozi', 'Zardozi'],
    ['gota', 'Gota Work'],
    ['sequin', 'Sequining'],
    ['mirror', 'Mirror Work'],
    ['embroider', 'Embroidered'],
    ['tilla', 'Embroidered'],
    ['print', 'Printed'],
    ['bead', 'Beading'],
  ]
  const key = normalizeText(text)
  for (const [token, label] of guesses) {
    if (key.includes(token) && findNamedId(options, label)) return label
  }
  return ''
}

function mapLining(product: ProductDetail, options: LaamNamedId[]): string {
  const text = Object.values(product.description_data.garment_materials).join(' ')
  if (/inner|lining/i.test(text) && findNamedId(options, 'Full Lining')) return 'Full Lining'
  return findNamedId(options, 'As shown in Picture')?.name ?? ''
}

const KIDS_SIZE_TO_LAAM: Record<string, string> = {
  '20': '2-3Y',
  '22': '4-5Y',
  '24': '5-6Y',
  '26': '6-7Y',
  '28': '8-9Y',
  '30': '9-10Y',
  '32': '10-11Y',
  '34': '12-13Y',
  '36': '13-14Y',
  '38': '14-15Y',
  '40': '16-17Y',
}

function kidsNumericSize(size: string): string {
  const match = size.trim().match(/^(?:size\s*)?(\d{2})$/i)
  return match?.[1] ?? ''
}

function mapSizeValue(size: string, catalog: LaamCatalog, category: LaamExportOptions['category']): string {
  const list = category === 'Kids' ? catalog.kidsSizeValues : catalog.sizeValues
  if (category === 'Kids') {
    const mapped = KIDS_SIZE_TO_LAAM[kidsNumericSize(size)]
    if (mapped && findNamedId(list, mapped)) return mapped
  }
  return findNamedId(list, size)?.name ?? size.trim()
}

function variantRows(product: ProductDetail): ProductVariantRow[] {
  if (product.variants_data.rows.length > 0) return product.variants_data.rows
  return [
    {
      color: '',
      size: '',
      sku: product.item_code,
      barcode: '',
      sale_price: product.sale_price != null ? String(product.sale_price) : '',
      retail_price: product.retail_price != null ? String(product.retail_price) : '',
      quantity: '',
    },
  ]
}

function materialForBottom(product: ProductDetail): string {
  const materials = product.description_data.garment_materials
  return (
    materials.trouser?.trim() ||
    materials.shalwar?.trim() ||
    materials.gharara?.trim() ||
    materials.sharara?.trim() ||
    materials.lehanga?.trim() ||
    materials.palazzo?.trim() ||
    materials.cegarette_pent?.trim() ||
    ''
  )
}

export function mapProductToLaamRows(product: ProductDetail, options: LaamExportOptions): LaamExportRow[] {
  const catalog = getLaamCatalog(options.category)
  const brand = laamBrandFromKey(options.brand)
  const attrs = catalog.attributes
  const fabricFallback = `${product.stuff} ${product.title}`
  const selected = new Set(product.description_data.selected_garment_types.map((slug) => slug.toLowerCase()))
  const shirt = mapFabricWithFallback(
    product.description_data.garment_materials.shirt ?? '',
    fabricFallback,
    attrs.shirtFabrics
  )
  const dupatta = selected.has('dupatta')
    ? mapFabricWithFallback(product.description_data.garment_materials.dupatta ?? '', fabricFallback, attrs.dupattaFabrics)
    : { fabric: '', detail: '' }
  const trouser = mapFabricWithFallback(materialForBottom(product), fabricFallback, attrs.trouserFabrics)
  const description = htmlToText(product.body_html) || product.title

  return variantRows(product).map((variant) => {
    const color = mapColor(variant.color, attrs.colorType)
    const price =
      variant.retail_price.trim() ||
      (product.retail_price != null ? String(product.retail_price) : '')
    const row: LaamExportRow = {
      Brand: brand.catalogName,
      'Product Title': product.title,
      Drop: '',
      Stores: options.store,
      COD: options.cod,
      Category: catalog.categoryName,
      'Bottom Style': mapBottomStyle(product, attrs.bottomStyle.options),
      Color: variant.color.trim(),
      'Color Type': color.type,
      'Color Type Detail': color.detail,
      'Dupatta Fabrics': dupatta.fabric,
      'Dupatta Fabrics Detail': dupatta.detail,
      'Number of Pieces': mapNumberOfPieces(product, attrs.numberOfPieces.options),
      'Product Type': options.productType,
      Season: options.season,
      'Shirt Fabrics': shirt.fabric,
      'Shirt Fabrics Detail': shirt.detail,
      'Top Fit': findNamedId(attrs.topFit.options, 'Regular Fit')?.name ?? 'Regular Fit',
      'Top Style': mapTopStyle(product.description_data.style_set, attrs.topStyle.options),
      'Trouser Fabrics': trouser.fabric,
      'Trouser Fabrics Detail': trouser.detail,
      'Work Technique': mapWorkTechnique(product, attrs.workTechnique.options),
      'Additional Description': description,
      Images: '',
      'Variant Type': options.category === 'Kids' ? 'Kids Size' : 'Size',
      'Variant Value': mapSizeValue(variant.size, catalog, options.category),
      'LAAM SKU': variant.sku.trim() || product.item_code,
      Barcode: String(variant.barcode ?? '').trim(),
      Sizechart: options.sizechart,
      Price: price,
      'Handling Days': options.handlingDays,
      'Sell Ahead': options.sellAhead,
    }
    if (attrs.liningAttached) {
      row['Lining Attached'] = mapLining(product, attrs.liningAttached.options)
    }
    return row
  })
}

export function fillLaamIdColumns(row: LaamExportRow, options: LaamExportOptions): LaamExportRow {
  const catalog = getLaamCatalog(options.category)
  const brand = findNamedId(catalog.brands, row.Brand)
  const store = findNamedId(catalog.stores[options.brand], row.Stores)
  const cod = findNamedId(catalog.cod, row.COD)
  const variantType = findNamedId(catalog.variantTypes, row['Variant Type'])
  const sizeList = options.category === 'Kids' ? catalog.kidsSizeValues : catalog.sizeValues
  const size = findNamedId(sizeList, row['Variant Value'])
  const sizechart = findNamedId(catalog.sizecharts, row.Sizechart)
  const attrs = catalog.attributes

  const withIds: LaamExportRow = {
    ...row,
    node_id: String(catalog.categoryNodeId),
    'Brand ID': brand ? String(brand.id) : '',
    'Drop ID': '',
    'Store ID': store ? String(store.id) : '',
    'COD ID': cod ? String(cod.id) : '',
    'Variant Type ID': variantType ? String(variantType.id) : '',
    'Variant Value ID': size ? String(size.id) : '',
    'Sizechart ID': sizechart ? String(sizechart.id) : '',
  }

  const assign = (label: string, attributeKey: string, detailLabel?: string) => {
    const attribute = attrs[attributeKey]
    if (!attribute) return
    const value = row[label] ?? ''
    const match = findNamedId(attribute.options, value)
    withIds[`${label} Name ID`] = value ? String(attribute.nameId) : ''
    withIds[`${label} ID`] = match ? String(match.id) : ''
    if (detailLabel) {
      const detailMatch = match ? findNamedId(attribute.details?.[match.name] ?? [], row[detailLabel] ?? '') : null
      withIds[`${detailLabel} ID`] = detailMatch ? String(detailMatch.id) : ''
    }
  }

  assign('Bottom Style', 'bottomStyle')
  assign('Color Type', 'colorType', 'Color Type Detail')
  assign('Dupatta Fabrics', 'dupattaFabrics', 'Dupatta Fabrics Detail')
  if (attrs.liningAttached) assign('Lining Attached', 'liningAttached')
  assign('Number of Pieces', 'numberOfPieces')
  assign('Product Type', 'productType')
  assign('Season', 'season')
  assign('Shirt Fabrics', 'shirtFabrics', 'Shirt Fabrics Detail')
  assign('Top Fit', 'topFit')
  assign('Top Style', 'topStyle')
  assign('Trouser Fabrics', 'trouserFabrics', 'Trouser Fabrics Detail')
  assign('Work Technique', 'workTechnique')
  return withIds
}
