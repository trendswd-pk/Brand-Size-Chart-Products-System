import {
  getResolvedShopifyStoreDomainSync,
} from '@/lib/shopifyStores'
import { getShopifyStoreContextDomain } from '@/lib/shopifyStoreContext'
import { resolveShopifyStoreDomain } from '@/lib/shopifyStoresServer'

const SHOPIFY_API_VERSION = '2024-10'

export type ShopifyProductStatus = 'ACTIVE' | 'DRAFT' | 'ARCHIVED'

export type ShopifyVariantInfo = {
  productStatus: ShopifyProductStatus
  onHandQuantity: number
  availableQuantity: number
  committedQuantity: number
  vendor: string
  /** GraphQL GIDs — used to build Admin variant URLs. */
  productId: string | null
  variantId: string | null
}

/** Admin deep-link to a product variant (opens Shopify admin). */
export function shopifyVariantAdminUrl(
  productId: string | null | undefined,
  variantId: string | null | undefined
): string | null {
  const productNumeric = String(productId ?? '')
    .split('/')
    .pop()
    ?.trim()
  const variantNumeric = String(variantId ?? '')
    .split('/')
    .pop()
    ?.trim()
  if (!productNumeric || !variantNumeric) return null
  try {
    const store = getShopifyStoreContextDomain() || getResolvedShopifyStoreDomainSync()
    return `https://${store}/admin/products/${productNumeric}/variants/${variantNumeric}`
  } catch {
    return null
  }
}

export type ShopifySkuIndex = Map<string, ShopifyVariantInfo>

export type ShopifyAccessTokenInfo = {
  token: string
  /** Scopes from client-credentials response; null when using SHOPIFY_ADMIN_ACCESS_TOKEN. */
  scopes: string[] | null
}

function parseShopifyScopeList(raw: unknown): string[] {
  return String(raw ?? '')
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export async function getShopifyAccessTokenInfo(): Promise<ShopifyAccessTokenInfo> {
  const store = await resolveShopifyStoreDomain()
  const clientId = process.env.SHOPIFY_CLIENT_ID?.trim()
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET?.trim()

  if (!clientId || !clientSecret) {
    const adminToken = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN?.trim()
    if (adminToken) return { token: adminToken, scopes: null }
    throw new Error(
      'Shopify credentials missing. Set SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET (or SHOPIFY_ADMIN_ACCESS_TOKEN) in .env.local / hosting env.'
    )
  }

  const cached = getCachedOAuthToken(store, clientId)
  if (cached) return cached

  const res = await fetch(`https://${store}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    }),
  })

  const payload = (await res.json().catch(() => ({}))) as {
    access_token?: string
    expires_in?: number
    scope?: string
    error?: string
    error_description?: string
  }

  if (!res.ok || !payload.access_token) {
    throw new Error(
      payload.error_description || payload.error || `Shopify token request failed (${res.status}).`
    )
  }

  const expiresIn = Number(payload.expires_in ?? 86_400)
  const scopes = parseShopifyScopeList(payload.scope)
  setCachedOAuthToken(store, clientId, payload.access_token, expiresIn, scopes)
  return { token: payload.access_token, scopes }
}

export async function getShopifyAccessToken(): Promise<string> {
  const info = await getShopifyAccessTokenInfo()
  return info.token
}

/** True when the current token is known to include the scope (unknown → true). */
export function shopifyTokenHasScope(scopes: string[] | null, needed: string): boolean {
  if (!scopes) return true
  const want = needed.trim().toLowerCase()
  return scopes.some((s) => s.trim().toLowerCase() === want)
}

export async function assertShopifyScope(needed: string): Promise<void> {
  clearShopifyOAuthTokenCache()
  const info = await getShopifyAccessTokenInfo()
  if (shopifyTokenHasScope(info.scopes, needed)) return
  const granted = info.scopes?.length ? info.scopes.join(', ') : '(none)'
  throw new Error(
    `Shopify access token is missing scope "${needed}". ` +
      `Granted on this environment: ${granted}. ` +
      `Enable ${needed} on the Shopify app used by this host’s SHOPIFY_CLIENT_ID, reinstall/reauthorize the app on the store, then redeploy/restart. ` +
      `Localhost and live each use their own env — browser cache does not affect this.`
  )
}

type CachedOAuthToken = {
  token: string
  expiresAt: number
  scopes: string[]
}

const oauthTokenCache = new Map<string, CachedOAuthToken>()

function oauthCacheKey(store: string, clientId: string): string {
  return `${store}::${clientId}`
}

function getCachedOAuthToken(store: string, clientId: string): ShopifyAccessTokenInfo | null {
  const entry = oauthTokenCache.get(oauthCacheKey(store, clientId))
  if (!entry) return null
  if (Date.now() >= entry.expiresAt - 60_000) {
    oauthTokenCache.delete(oauthCacheKey(store, clientId))
    return null
  }
  return { token: entry.token, scopes: entry.scopes }
}

function setCachedOAuthToken(
  store: string,
  clientId: string,
  token: string,
  expiresInSeconds: number,
  scopes: string[]
): void {
  oauthTokenCache.set(oauthCacheKey(store, clientId), {
    token,
    scopes,
    expiresAt: Date.now() + Math.max(60, expiresInSeconds) * 1000,
  })
}

/** Drop cached client-credentials tokens (e.g. after Shopify app scopes change). */
export function clearShopifyOAuthTokenCache(): void {
  oauthTokenCache.clear()
}

export function normalizeShopifySku(value: string | null | undefined): string {
  return String(value ?? '').trim().toUpperCase()
}

/** Include Active, Draft, and Archived so POS verify matches SKUs in any product status. */
const SHOPIFY_VARIANTS_STATUS_QUERY =
  '(product_status:active OR product_status:draft OR product_status:archived)'

const VARIANTS_QUERY = `
  query ProductVariants($cursor: String, $query: String) {
    productVariants(first: 250, after: $cursor, query: $query) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          sku
          inventoryQuantity
          product {
            id
            status
            vendor
          }
          inventoryItem {
            inventoryLevels(first: 50) {
              edges {
                node {
                  quantities(names: ["on_hand", "available", "committed"]) {
                    name
                    quantity
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`

function preferShopifyProductStatus(
  existing: ShopifyProductStatus | undefined,
  next: ShopifyProductStatus
): ShopifyProductStatus {
  if (!existing) return next
  const rank: Record<ShopifyProductStatus, number> = {
    ACTIVE: 3,
    DRAFT: 2,
    ARCHIVED: 1,
  }
  return (rank[next] ?? 0) >= (rank[existing] ?? 0) ? next : existing
}

type VariantNode = {
  id?: string | null
  sku?: string | null
  inventoryQuantity?: number | null
  product?: { id?: string | null; status?: string | null; vendor?: string | null }
  inventoryItem?: {
    inventoryLevels?: {
      edges?: Array<{
        node?: {
          quantities?: Array<{ name?: string | null; quantity?: number | null }>
        }
      }>
    }
  }
}

function extractInventoryQuantities(node: VariantNode | undefined): {
  onHandQuantity: number
  availableQuantity: number
  committedQuantity: number
} {
  if (!node) return { onHandQuantity: 0, availableQuantity: 0, committedQuantity: 0 }

  let onHandQuantity = 0
  let availableQuantity = 0
  let committedQuantity = 0
  const levels = node.inventoryItem?.inventoryLevels?.edges ?? []
  for (const edge of levels) {
    const quantities = edge.node?.quantities ?? []
    const onHand = quantities.find((entry) => entry.name === 'on_hand')?.quantity
    const available = quantities.find((entry) => entry.name === 'available')?.quantity
    const committed = quantities.find((entry) => entry.name === 'committed')?.quantity
    if (typeof onHand === 'number' && Number.isFinite(onHand)) onHandQuantity += onHand
    if (typeof available === 'number' && Number.isFinite(available)) availableQuantity += available
    if (typeof committed === 'number' && Number.isFinite(committed)) committedQuantity += committed
  }
  if (levels.length > 0) return { onHandQuantity, availableQuantity, committedQuantity }

  const fallback = node.inventoryQuantity
  const quantity = typeof fallback === 'number' && Number.isFinite(fallback) ? fallback : 0
  return { onHandQuantity: quantity, availableQuantity: quantity, committedQuantity: 0 }
}

function mergeVariantInfo(
  existing: ShopifyVariantInfo | undefined,
  status: ShopifyProductStatus,
  onHandQuantity: number,
  availableQuantity: number,
  committedQuantity: number,
  productId: string | null,
  variantId: string | null,
  vendor: string
): ShopifyVariantInfo {
  if (!existing) {
    return {
      productStatus: status,
      onHandQuantity,
      availableQuantity,
      committedQuantity,
      vendor,
      productId,
      variantId,
    }
  }
  return {
    productStatus: preferShopifyProductStatus(existing.productStatus, status),
    onHandQuantity: existing.onHandQuantity + onHandQuantity,
    availableQuantity: existing.availableQuantity + availableQuantity,
    committedQuantity: existing.committedQuantity + committedQuantity,
    vendor: existing.vendor || vendor,
    productId: existing.productId || productId,
    variantId: existing.variantId || variantId,
  }
}

function normalizeShopifyProductStatus(value: string | null | undefined): ShopifyProductStatus {
  const status = String(value ?? 'ACTIVE').trim().toUpperCase()
  if (status === 'DRAFT') return 'DRAFT'
  if (status === 'ARCHIVED') return 'ARCHIVED'
  return 'ACTIVE'
}

type VariantsResponse = {
  data?: {
    productVariants?: {
      pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }
      edges?: Array<{
        node?: VariantNode
      }>
    }
  }
  errors?: Array<{ message?: string }>
}

export async function fetchAllShopifySkus(
  onProgress?: (fetched: number) => void
): Promise<ShopifySkuIndex> {
  const store = await resolveShopifyStoreDomain()
  const token = await getShopifyAccessToken()
  const index: ShopifySkuIndex = new Map()
  let cursor: string | null = null
  let fetched = 0

  while (true) {
    const res = await fetch(`https://${store}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': token,
      },
      body: JSON.stringify({
        query: VARIANTS_QUERY,
        variables: { cursor, query: SHOPIFY_VARIANTS_STATUS_QUERY },
      }),
    })

    const payload = (await res.json().catch(() => ({}))) as VariantsResponse

    if (!res.ok) {
      throw new Error(`Shopify API error (${res.status}).`)
    }

    if (payload.errors?.length) {
      throw new Error(payload.errors.map((e) => e.message).filter(Boolean).join(' ') || 'Shopify GraphQL error.')
    }

    const connection = payload.data?.productVariants
    const edges = connection?.edges ?? []

    for (const edge of edges) {
      const sku = normalizeShopifySku(edge.node?.sku)
      if (!sku) continue
      const status = normalizeShopifyProductStatus(edge.node?.product?.status)
      const { onHandQuantity, availableQuantity, committedQuantity } = extractInventoryQuantities(edge.node)
      const productId = edge.node?.product?.id ? String(edge.node.product.id) : null
      const variantId = edge.node?.id ? String(edge.node.id) : null
      const vendor = String(edge.node?.product?.vendor ?? '').trim()
      index.set(
        sku,
        mergeVariantInfo(
          index.get(sku),
          status,
          onHandQuantity,
          availableQuantity,
          committedQuantity,
          productId,
          variantId,
          vendor
        )
      )
    }

    fetched += edges.length
    onProgress?.(fetched)

    if (!connection?.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor ?? null
    if (!cursor) break
  }

  return index
}
