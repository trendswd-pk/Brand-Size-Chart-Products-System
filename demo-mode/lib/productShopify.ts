import { PRODUCT_STATUS, fetchProductDetails, updateProductDetailStatus } from '@/lib/productDetails'
import type { ShopifyProductCreateResult } from '@/lib/shopifyProductPush'
import { SIZE_CHART_STATUS, fetchSizeChartById, updateSizeChartStatus } from '@/lib/sizeCharts'
import { listDemoShopifyStores } from '@/lib/shopifyStores'

export type CreateProductOnShopifyInput = {
  id: string
  storeId: string
  sizeChartImageBase64?: string
  sizeChartImageFilename?: string
}

export type CreateProductOnShopifyResult = ShopifyProductCreateResult & {
  ok: true
  demo: true
}

/** Demo Mode: no network — returns a mock Shopify create success and marks statuses Updated. */
export async function createProductOnShopify(
  input: CreateProductOnShopifyInput
): Promise<CreateProductOnShopifyResult> {
  const products = await fetchProductDetails([])
  const product = products.find((row) => row.id === input.id)
  if (!product) throw new Error('Product not found.')
  const store = listDemoShopifyStores().find((row) => row.id === input.storeId)
  if (!store) throw new Error('Select a connected Shopify store.')

  await updateProductDetailStatus(input.id, PRODUCT_STATUS.updated, [])

  let sizeChartStatus: string | null = null
  if (product.size_chart_id) {
    const chart = await fetchSizeChartById(product.size_chart_id)
    if (chart) {
      await updateSizeChartStatus(chart.id, chart.category, SIZE_CHART_STATUS.updated)
      sizeChartStatus = SIZE_CHART_STATUS.updated
    }
  }

  const handle = `demo-product-${String(input.id).slice(0, 12)}`
  const hasSizeChart = Boolean(input.sizeChartImageBase64?.trim())
  return {
    ok: true,
    demo: true,
    productId: `gid://shopify/Product/demo-${input.id}`,
    handle,
    title: product.title || 'Demo Shopify Product',
    adminUrl: `https://${store.domain}/admin`,
    storeName: store.shop_name || store.domain,
    storeDomain: store.domain,
    sizeChartMetafield: hasSizeChart ? 'set' : 'skipped',
    sizeChartImageUrl: hasSizeChart ? 'https://cdn.shopify.com/demo-size-chart.png' : null,
    publicationsEnabled: ['Online Store', 'Point of Sale', 'Shop'],
    productStatus: PRODUCT_STATUS.updated,
    sizeChartStatus,
  }
}
