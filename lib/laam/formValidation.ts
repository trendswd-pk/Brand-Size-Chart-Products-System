import type { LaamNamedId } from '@/lib/laam/types'

export type LaamFormListsForValidation = {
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

export type LaamVariantFieldsForValidation = {
  'Variant Value': string
  'LAAM SKU': string
  Barcode: string
  Price: string
}

export type LaamMissingField = {
  key: string
  label: string
}

function text(value: unknown): string {
  return String(value ?? '').trim()
}

function listHasName(list: LaamNamedId[], value: string): boolean {
  const needle = value.trim().toLowerCase()
  if (!needle) return false
  return list.some((item) => String(item.name).trim().toLowerCase() === needle)
}

export const LAAM_MIN_IMAGE_URLS = 3

export function listLaamImageUrls(value: string): string[] {
  const seen = new Set<string>()
  const urls: string[] = []
  for (const part of value.split(/[\s,]+/)) {
    const url = part.trim()
    if (!/^https?:\/\//i.test(url)) continue
    const key = url.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    urls.push(url)
  }
  return urls
}

export function countLaamImageUrls(value: string): number {
  return listLaamImageUrls(value).length
}

export function formatLaamImageField(value: string): string {
  const urls = listLaamImageUrls(value)
  if (urls.length === 0) return value.trim()
  return urls.map((url) => `${url},`).join('\n')
}

export function laamPiecesNeedDupatta(pieces: string): boolean {
  return /dupatta/i.test(pieces)
}

export function laamPiecesNeedBottom(pieces: string): boolean {
  const value = pieces.trim()
  if (!value) return true
  return /bottom/i.test(value)
}

export function laamReviewShowsDetail(parent: string, details: Record<string, LaamNamedId[]>): boolean {
  const key = parent.trim()
  return Boolean(key) && (details[key] ?? []).length > 0
}

export function clearUnusedLaamReviewFields(
  fields: Record<string, string>,
  lists: Pick<
    LaamFormListsForValidation,
    'hasLining' | 'colorTypeDetails' | 'shirtFabricDetails' | 'trouserFabricDetails' | 'dupattaFabricDetails'
  >
): Record<string, string> {
  const next = { ...fields }
  const pieces = text(next['Number of Pieces'])
  if (!laamPiecesNeedDupatta(pieces)) {
    next['Dupatta Fabrics'] = ''
    next['Dupatta Fabrics Detail'] = ''
  }
  if (!laamPiecesNeedBottom(pieces)) {
    next['Bottom Style'] = ''
    next['Trouser Fabrics'] = ''
    next['Trouser Fabrics Detail'] = ''
  }
  if (!lists.hasLining) next['Lining Attached'] = ''
  if (!laamReviewShowsDetail(next['Color Type'] ?? '', lists.colorTypeDetails)) {
    next['Color Type Detail'] = ''
  }
  if (!laamReviewShowsDetail(next['Shirt Fabrics'] ?? '', lists.shirtFabricDetails)) {
    next['Shirt Fabrics Detail'] = ''
  }
  if (!laamReviewShowsDetail(next['Trouser Fabrics'] ?? '', lists.trouserFabricDetails)) {
    next['Trouser Fabrics Detail'] = ''
  }
  if (!laamReviewShowsDetail(next['Dupatta Fabrics'] ?? '', lists.dupattaFabricDetails)) {
    next['Dupatta Fabrics Detail'] = ''
  }
  return next
}

export function missingLaamOptionFields(input: {
  store: string
  sizechart: string
  cod: string
  season: string
  productType: string
  handlingDays: string
  sellAhead: string
  lists?: Pick<LaamFormListsForValidation, 'stores' | 'sizecharts' | 'cod' | 'seasons' | 'productTypes'> | null
}): LaamMissingField[] {
  const missing: LaamMissingField[] = []
  const store = text(input.store)
  const sizechart = text(input.sizechart)
  const cod = text(input.cod)
  const season = text(input.season)
  const productType = text(input.productType)
  const handlingDays = text(input.handlingDays)
  const sellAhead = text(input.sellAhead)

  if (!store || (input.lists && !listHasName(input.lists.stores, store))) {
    missing.push({ key: 'Stores', label: 'Store' })
  }
  if (!sizechart || (input.lists && !listHasName(input.lists.sizecharts, sizechart))) {
    missing.push({ key: 'Sizechart', label: 'Size chart' })
  }
  if (!cod || (input.lists && !listHasName(input.lists.cod, cod))) {
    missing.push({ key: 'COD', label: 'COD' })
  }
  if (!season || (input.lists && !listHasName(input.lists.seasons, season))) {
    missing.push({ key: 'Season', label: 'Season' })
  }
  if (!productType || (input.lists && !listHasName(input.lists.productTypes, productType))) {
    missing.push({ key: 'Product Type', label: 'Product type' })
  }
  if (!/^\d+(\.\d+)?$/.test(handlingDays)) {
    missing.push({ key: 'Handling Days', label: 'Handling days' })
  }
  if (!/^\d+(\.\d+)?$/.test(sellAhead)) {
    missing.push({ key: 'Sell Ahead', label: 'Sell ahead' })
  }
  return missing
}

export type LaamColorGroupForValidation = {
  color: string
  colorType: string
  colorTypeDetail: string
}

export function missingLaamReviewFields(input: {
  fields: Record<string, string>
  variants: LaamVariantFieldsForValidation[]
  lists: LaamFormListsForValidation
  store: string
  sizechart: string
  cod: string
  season: string
  productType: string
  handlingDays: string
  sellAhead: string
  colors?: LaamColorGroupForValidation[]
}): LaamMissingField[] {
  const fields = input.fields
  const missing = missingLaamOptionFields({
    store: input.store,
    sizechart: input.sizechart,
    cod: input.cod,
    season: input.season,
    productType: input.productType,
    handlingDays: input.handlingDays,
    sellAhead: input.sellAhead,
    lists: input.lists,
  })

  const requireChoice = (key: string, label: string, list: LaamNamedId[]) => {
    const value = text(fields[key])
    if (!value || !listHasName(list, value)) missing.push({ key, label })
  }

  const requireDetail = (
    parentKey: string,
    detailKey: string,
    detailLabel: string,
    details: Record<string, LaamNamedId[]>
  ) => {
    const parent = text(fields[parentKey])
    const detail = text(fields[detailKey])
    const options = details[parent] ?? []
    if (!parent || options.length === 0) return
    if (!detail || !listHasName(options, detail)) missing.push({ key: detailKey, label: detailLabel })
  }

  if (!text(fields['Product Title'])) missing.push({ key: 'Product Title', label: 'Product title' })
  const pieces = text(fields['Number of Pieces'])
  const needBottom = laamPiecesNeedBottom(pieces)
  const needDupatta = laamPiecesNeedDupatta(pieces)

  if (needBottom) {
    requireChoice('Bottom Style', 'Bottom Style', input.lists.bottomStyle)
    requireChoice('Trouser Fabrics', 'Trouser Fabrics', input.lists.trouserFabrics)
    requireDetail(
      'Trouser Fabrics',
      'Trouser Fabrics Detail',
      'Trouser Fabrics Detail',
      input.lists.trouserFabricDetails
    )
  }
  const colorGroups = (input.colors ?? []).filter((group) => text(group.color))
  if (colorGroups.length > 1) {
    for (const group of colorGroups) {
      const colorType = text(group.colorType)
      const detail = text(group.colorTypeDetail)
      const detailOptions = input.lists.colorTypeDetails[colorType] ?? []
      if (!colorType || !listHasName(input.lists.colorType, colorType)) {
        missing.push({ key: `color:${group.color}:Color Type`, label: `${group.color} Color Type` })
      }
      if (colorType && detailOptions.length > 0 && (!detail || !listHasName(detailOptions, detail))) {
        missing.push({
          key: `color:${group.color}:Color Type Detail`,
          label: `${group.color} Color Type Detail`,
        })
      }
    }
  } else {
    requireChoice('Color Type', 'Color Type', input.lists.colorType)
    requireDetail('Color Type', 'Color Type Detail', 'Color Type Detail', input.lists.colorTypeDetails)
  }
  requireChoice('Top Fit', 'Top Fit', input.lists.topFit)
  requireChoice('Top Style', 'Top Style', input.lists.topStyle)
  requireChoice('Work Technique', 'Work Technique', input.lists.workTechnique)
  requireChoice('Number of Pieces', 'Number of Pieces', input.lists.numberOfPieces)
  requireChoice('Shirt Fabrics', 'Shirt Fabrics', input.lists.shirtFabrics)
  requireDetail('Shirt Fabrics', 'Shirt Fabrics Detail', 'Shirt Fabrics Detail', input.lists.shirtFabricDetails)
  if (input.lists.hasLining) {
    requireChoice('Lining Attached', 'Lining Attached', input.lists.liningAttached)
  }
  if (!text(fields['Additional Description'])) {
    missing.push({ key: 'Additional Description', label: 'Additional description' })
  }
  if (countLaamImageUrls(text(fields.Images)) < LAAM_MIN_IMAGE_URLS) {
    missing.push({ key: 'Images', label: 'Images' })
  }

  if (needDupatta) {
    requireChoice('Dupatta Fabrics', 'Dupatta Fabrics', input.lists.dupattaFabrics)
    requireDetail(
      'Dupatta Fabrics',
      'Dupatta Fabrics Detail',
      'Dupatta Fabrics Detail',
      input.lists.dupattaFabricDetails
    )
  }

  input.variants.forEach((variant, index) => {
    const size = text(variant['Variant Value'])
    if (!size || !listHasName(input.lists.sizes, size)) {
      missing.push({ key: `variant:${index}:Variant Value`, label: `Size ${index + 1}` })
    }
    if (!text(variant['LAAM SKU'])) {
      missing.push({ key: `variant:${index}:LAAM SKU`, label: `LAAM SKU ${index + 1}` })
    }
    if (!text(variant.Barcode)) {
      missing.push({ key: `variant:${index}:Barcode`, label: `Barcode ${index + 1}` })
    }
    if (!/^\d+(\.\d+)?$/.test(text(variant.Price))) {
      missing.push({ key: `variant:${index}:Price`, label: `Price ${index + 1}` })
    }
  })

  return missing
}
