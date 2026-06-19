const SHOPIFY_API_VERSION = '2024-10'

export type ShopifyProductStatus = 'ACTIVE' | 'DRAFT' | 'ARCHIVED'

export type ShopifySkuIndex = Map<string, ShopifyProductStatus>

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
          product {
            status
          }
        }
      }
    }
  }
`

type VariantsResponse = {
  data?: {
    productVariants?: {
      pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }
      edges?: Array<{
        node?: {
          sku?: string | null
          product?: { status?: string | null }
        }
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
      const existing = index.get(sku)
      if (!existing || status === 'ACTIVE') {
        index.set(sku, status)
      }
    }

    fetched += edges.length
    onProgress?.(fetched)

    if (!connection?.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor ?? null
    if (!cursor) break
  }

  return index
}
