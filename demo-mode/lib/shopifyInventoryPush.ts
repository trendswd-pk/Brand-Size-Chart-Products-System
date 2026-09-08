/** Demo Mode: Shopify inventory push disabled. */
export async function pushShopifyInventory(): Promise<never> {
  throw new Error('Demo Mode: Shopify disabled')
}
