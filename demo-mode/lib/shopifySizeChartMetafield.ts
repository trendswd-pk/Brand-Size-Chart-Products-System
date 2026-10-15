export const SHOPIFY_PRODUCT_SIZE_CHART_METAFIELD = {
  namespace: 'custom',
  key: 'products_size_chart',
  type: 'file_reference',
} as const

export type ShopifySizeChartImageInput = {
  base64: string
  filename?: string
  alt?: string
}

export type ShopifySizeChartMetafieldResult = {
  fileId: string
  imageUrl: string | null
}

export type AttachSizeChartToProductsResult = ShopifySizeChartMetafieldResult & {
  updatedProductIds: string[]
  failed: Array<{ productId: string; error: string }>
}

export async function attachSizeChartImageMetafield(_options: {
  productId: string
  image: ShopifySizeChartImageInput
}): Promise<ShopifySizeChartMetafieldResult> {
  throw new Error('Demo Mode: Shopify disabled — use sizeChartShopifyUpdate client helpers.')
}

export async function attachSizeChartImageMetafieldToProducts(_options: {
  productIds: string[]
  image: ShopifySizeChartImageInput
}): Promise<AttachSizeChartToProductsResult> {
  throw new Error('Demo Mode: Shopify disabled — use sizeChartShopifyUpdate client helpers.')
}
