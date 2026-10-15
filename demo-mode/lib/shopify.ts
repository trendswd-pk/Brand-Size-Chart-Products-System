/** Demo Mode: Shopify admin API disabled. */

export function normalizeShopifySku(sku: string): string {
  return String(sku ?? '').trim().toUpperCase()
}

export async function getShopifyAccessToken(): Promise<never> {
  throw new Error('Demo Mode: Shopify disabled')
}

export async function getShopifyAccessTokenInfo(): Promise<never> {
  throw new Error('Demo Mode: Shopify disabled')
}

export function shopifyTokenHasScope(_scopes: string[] | null, _needed: string): boolean {
  return false
}

export async function assertShopifyScope(_needed: string): Promise<never> {
  throw new Error('Demo Mode: Shopify disabled')
}

export function clearShopifyOAuthTokenCache(): void {
  // no-op in Demo Mode
}
