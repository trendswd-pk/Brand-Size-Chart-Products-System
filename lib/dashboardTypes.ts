export type DashboardProductRow = {
  id: string
  title: string
  itemCode: string
  category: string
  status: string
  sizeChartRequired: boolean
  hasSizeChart: boolean
  updatedAt: string
}

export type DashboardChartRow = {
  id: string
  articleCode: string
  brand: string
  category: 'women' | 'kids'
  status: string
  updatedAt: string
}

export type DashboardBrandStock = {
  brand: string
  skuCount: number
  quantity: number
}

export type DashboardPosGroupCount = {
  label: string
  value: string
  count: number
}

export type DashboardProductsSection = {
  total: number
  pending: number
  processing: number
  updated: number
  women: number
  kids: number
  missingSizeChart: number
  recent: DashboardProductRow[]
  needsChart: DashboardProductRow[]
}

export type DashboardSizeChartsSection = {
  women: { updated: number; pending: number; total: number }
  kids: { updated: number; pending: number; total: number }
  pending: DashboardChartRow[]
}

export type DashboardPosStockSection = {
  skuCount: number
  totalQuantity: number
  zeroQuantity: number
  unchecked: number
  onShopify: number
  notOnShopify: number
  notOnShopifyNames: number
  notOnShopifyByStuff: DashboardPosGroupCount[]
  notOnShopifyByCategory: DashboardPosGroupCount[]
  brandMismatch: number
  brands: DashboardBrandStock[]
}

export type DashboardStrStockSection = {
  skuCount: number
  totalReceived: number
  unchecked: number
  onShopify: number
  notOnShopify: number
}

export type DashboardShopifyStore = {
  id: string
  name: string
  domain: string
  isDefault: boolean
  lastVerifiedAt: string | null
}

export type DashboardShopifySection = {
  stores: DashboardShopifyStore[]
}

export type DashboardPayload = {
  generatedAt: string
  products: DashboardProductsSection | null
  sizeCharts: DashboardSizeChartsSection | null
  posStock: DashboardPosStockSection | null
  strStock: DashboardStrStockSection | null
  shopify: DashboardShopifySection | null
}
