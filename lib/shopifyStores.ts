export type ShopifyStoreRow = {
  id: string
  domain: string
  shop_name: string
  is_default: boolean
  last_verified_at: string | null
  created_at: string
  updated_at: string
  matchedBrands?: string[]
}

const DOMAIN_CACHE_TTL_MS = 15_000

let cachedDefaultDomain: { domain: string; expiresAt: number } | null = null

export function normalizeShopifyStoreDomain(raw: string): string {
  let value = String(raw ?? '').trim().toLowerCase()
  if (!value) return ''

  value = value.replace(/^https?:\/\//, '')
  value = value.replace(/\/.*$/, '')
  value = value.replace(/:\d+$/, '')

  const adminMatch = value.match(/^admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)$/)
  if (adminMatch) return `${adminMatch[1]}.myshopify.com`

  const storePathMatch = String(raw ?? '')
    .trim()
    .toLowerCase()
    .match(/admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/)
  if (storePathMatch) return `${storePathMatch[1]}.myshopify.com`

  if (/^[a-z0-9][a-z0-9-]*$/.test(value)) {
    return `${value}.myshopify.com`
  }

  return value
}

export function isValidShopifyStoreDomain(domain: string): boolean {
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain)
}

export function envShopifyStoreDomainFallback(): string {
  const candidates = [
    process.env.SHOPIFY_STORE_DOMAIN,
    process.env.SHOPIFY_STORE_DOMAIN_01,
  ]
  for (const raw of candidates) {
    const domain = normalizeShopifyStoreDomain(String(raw ?? ''))
    if (domain && isValidShopifyStoreDomain(domain)) return domain
  }
  return ''
}

export function setCachedDefaultShopifyStoreDomain(domain: string | null): void {
  if (!domain) {
    cachedDefaultDomain = null
    return
  }
  cachedDefaultDomain = { domain, expiresAt: Date.now() + DOMAIN_CACHE_TTL_MS }
}

export function getCachedDefaultShopifyStoreDomain(): string | null {
  if (!cachedDefaultDomain) return null
  if (Date.now() >= cachedDefaultDomain.expiresAt) {
    cachedDefaultDomain = null
    return null
  }
  return cachedDefaultDomain.domain
}

/** Sync fallback for Admin URLs after a domain has already been resolved on the server. */
export function getResolvedShopifyStoreDomainSync(): string {
  const cached = getCachedDefaultShopifyStoreDomain()
  if (cached) return cached
  const envDomain = envShopifyStoreDomainFallback()
  if (envDomain) return envDomain
  throw new Error('No Shopify store is connected. Open Settings → Shopify Stores and connect a store domain.')
}
