export type UpdateSizeChartOnShopifyInput = {
  sizeChartId: string
  category: 'women' | 'kids'
  productIds: string[]
  sizeChartImageBase64: string
  sizeChartImageFilename?: string
  storeId?: string
}

export type UpdateSizeChartOnShopifyResult = {
  updatedCount: number
  failedCount: number
  updatedProductIds: string[]
  failed: Array<{ productId: string; error: string }>
  sizeChartStatus: string | null
  imageUrl: string | null
  storeName?: string
  storeDomain?: string
}

export async function updateSizeChartOnShopifyProducts(
  input: UpdateSizeChartOnShopifyInput
): Promise<UpdateSizeChartOnShopifyResult> {
  const res = await fetch('/api/shopify/update-size-chart', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(input),
  })

  const payload = (await res.json().catch(() => ({}))) as UpdateSizeChartOnShopifyResult & {
    error?: string
  }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to update size chart on Shopify products.')
  }
  return payload
}
