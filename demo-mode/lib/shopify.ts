/** Demo Mode: Shopify admin API disabled. */

export function normalizeShopifySku(sku: string): string {
  return String(sku ?? '').trim().toUpperCase()
}

export async function getShopifyAccessToken(): Promise<never> {
  throw new Error('Demo Mode: Shopify disabled')
}

export function clearShopifyOAuthTokenCache(): void {
  // no-op in Demo Mode
}
