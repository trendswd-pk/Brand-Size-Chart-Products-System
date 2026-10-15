import { SIZE_CHART_STATUS, updateSizeChartStatus } from '@/lib/sizeCharts'

export type UpdateSizeChartOnShopifyInput = {
  sizeChartId: string
  category: 'women' | 'kids'
  productIds: string[]
  sizeChartImageBase64: string
  sizeChartImageFilename?: string
}

export type UpdateSizeChartOnShopifyResult = {
  updatedCount: number
  failedCount: number
  updatedProductIds: string[]
  failed: Array<{ productId: string; error: string }>
  sizeChartStatus: string | null
  imageUrl: string | null
  demo?: true
}

/** Demo Mode: no network — marks the chart Updated and returns a mock Shopify success. */
export async function updateSizeChartOnShopifyProducts(
  input: UpdateSizeChartOnShopifyInput
): Promise<UpdateSizeChartOnShopifyResult> {
  const productIds = [
    ...new Set(input.productIds.map((id) => String(id ?? '').trim()).filter(Boolean)),
  ]
  if (!productIds.length) {
    throw new Error('Select at least one Shopify product.')
  }
  if (!String(input.sizeChartImageBase64 ?? '').trim()) {
    throw new Error('Size chart image is required.')
  }

  await updateSizeChartStatus(input.sizeChartId, input.category, SIZE_CHART_STATUS.updated)

  return {
    updatedCount: productIds.length,
    failedCount: 0,
    updatedProductIds: productIds,
    failed: [],
    sizeChartStatus: SIZE_CHART_STATUS.updated,
    imageUrl: 'https://cdn.shopify.com/demo-size-chart.png',
    demo: true,
  }
}
