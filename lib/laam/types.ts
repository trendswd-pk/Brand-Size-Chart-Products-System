export type LaamCategory = 'Women' | 'Kids'
export type LaamBrandKey = 'shaposh' | 'subrang'
export type LaamExportFormat = 'xlsx' | 'csv'

export type LaamNamedId = {
  name: string
  id: string | number
}

export type LaamAttributeList = {
  nameId: number
  options: LaamNamedId[]
  details?: Record<string, LaamNamedId[]>
}

export type LaamCatalog = {
  category: LaamCategory
  sheetName: string
  templateFile: string
  categoryName: string
  categoryNodeId: number
  maxRows: number
  brands: LaamNamedId[]
  stores: {
    subrang: LaamNamedId[]
    shaposh: LaamNamedId[]
  }
  cod: LaamNamedId[]
  variantTypes: LaamNamedId[]
  sizeValues: LaamNamedId[]
  kidsSizeValues: LaamNamedId[]
  sizecharts: LaamNamedId[]
  productHeaders: string[]
  attributes: Record<string, LaamAttributeList>
}

export type LaamExportOptions = {
  category: LaamCategory
  brand: LaamBrandKey
  format: LaamExportFormat
  store: string
  sizechart: string
  cod: string
  season: string
  productType: string
  handlingDays: string
  sellAhead: string
}

export type LaamExportRow = Record<string, string>
