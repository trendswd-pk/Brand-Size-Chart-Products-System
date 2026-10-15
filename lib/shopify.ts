const SHOPIFY_API_VERSION = '2024-10'

export type ShopifyProductStatus = 'ACTIVE' | 'DRAFT' | 'ARCHIVED'

export type ShopifyVariantInfo = {
  productStatus: ShopifyProductStatus
  onHandQuantity: number
  availableQuantity: number
  committedQuantity: number
}

export type ShopifySkuIndex = Map<string, ShopifyVariantInfo>

function getShopifyStoreDomain(): string {
  const store = process.env.SHOPIFY_STORE_DOMAIN?.trim()
  if (!store) throw new Error('SHOPIFY_STORE_DOMAIN is not configured.')
  return store.replace(/^https?:\/\//, '').replace(/\/$/, '')
}

export async function getShopifyAccessToken(): Promise<string> {
  const adminToken = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN?.trim()
  if (adminToken) return adminToken

  const store = getShopifyStoreDomain()
  const clientId = process.env.SHOPIFY_CLIENT_ID?.trim()
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET?.trim()

  if (!clientId || !clientSecret) {
    throw new Error(
      'Shopify credentials missing. Set SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET (or SHOPIFY_ADMIN_ACCESS_TOKEN) in .env.local.'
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
    error?: string
    error_description?: string
  }

  if (!res.ok || !payload.access_token) {
    throw new Error(
      payload.error_description || payload.error || `Shopify token request failed (${res.status}).`
    )
  }

  const expiresIn = Number(payload.expires_in ?? 86_400)
  setCachedOAuthToken(store, clientId, payload.access_token, expiresIn)
  return payload.access_token
}

type CachedOAuthToken = {
  token: string
  expiresAt: number
}

const oauthTokenCache = new Map<string, CachedOAuthToken>()

function oauthCacheKey(store: string, clientId: string): string {
  return `${store}::${clientId}`
}

function getCachedOAuthToken(store: string, clientId: string): string | null {
  const entry = oauthTokenCache.get(oauthCacheKey(store, clientId))
  if (!entry) return null
  if (Date.now() >= entry.expiresAt - 60_000) {
    oauthTokenCache.delete(oauthCacheKey(store, clientId))
    return null
  }
  return entry.token
}

function setCachedOAuthToken(store: string, clientId: string, token: string, expiresInSeconds: number): void {
  oauthTokenCache.set(oauthCacheKey(store, clientId), {
    token,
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

const VARIANTS_QUERY = `
  query ProductVariants($cursor: String) {
    productVariants(first: 250, after: $cursor) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          sku
          inventoryQuantity
          product {
            status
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

type VariantNode = {
  sku?: string | null
  inventoryQuantity?: number | null
  product?: { status?: string | null }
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
  committedQuantity: number
): ShopifyVariantInfo {
  if (!existing) return { productStatus: status, onHandQuantity, availableQuantity, committedQuantity }
  return {
    productStatus: status === 'ACTIVE' ? status : existing.productStatus,
    onHandQuantity: existing.onHandQuantity + onHandQuantity,
    availableQuantity: existing.availableQuantity + availableQuantity,
    committedQuantity: existing.committedQuantity + committedQuantity,
  }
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
  const store = getShopifyStoreDomain()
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
        variables: { cursor },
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
      const status = String(edge.node?.product?.status ?? 'ACTIVE').toUpperCase() as ShopifyProductStatus
      const { onHandQuantity, availableQuantity, committedQuantity } = extractInventoryQuantities(edge.node)
      index.set(sku, mergeVariantInfo(index.get(sku), status, onHandQuantity, availableQuantity, committedQuantity))
    }

    fetched += edges.length
    onProgress?.(fetched)

    if (!connection?.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor ?? null
    if (!cursor) break
  }

  return index
}
