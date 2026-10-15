import { getShopifyAccessToken } from '@/lib/shopify'

const SHOPIFY_API_VERSION = '2024-10'

export type ShopifyCollectionOption = {
  id: string
  handle: string
  title: string
}

const COLLECTIONS_QUERY = `
  query ShopifyCollections($cursor: String) {
    collections(first: 100, after: $cursor, sortKey: TITLE) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          handle
          title
        }
      }
    }
  }
`

type CollectionsResponse = {
  collections?: {
    pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }
    edges?: Array<{
      node?: { id?: string | null; handle?: string | null; title?: string | null } | null
    } | null>
  }
}

function getShopifyStoreDomain(): string {
  const store = process.env.SHOPIFY_STORE_DOMAIN?.trim()
  if (!store) throw new Error('SHOPIFY_STORE_DOMAIN is not configured.')
  return store.replace(/^https?:\/\//, '').replace(/\/$/, '')
}

async function runShopifyGraphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const store = getShopifyStoreDomain()
  const token = await getShopifyAccessToken()
  const res = await fetch(`https://${store}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': token,
    },
    body: JSON.stringify({ query, variables }),
  })

  const payload = (await res.json().catch(() => ({}))) as {
    data?: T
    errors?: Array<{ message?: string }>
  }

  if (!res.ok) {
    throw new Error(`Shopify API error (${res.status}).`)
  }

  if (payload.errors?.length) {
    throw new Error(
      payload.errors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify GraphQL error.'
    )
  }

  if (!payload.data) {
    throw new Error('Shopify GraphQL returned no data.')
  }

  return payload.data
}

/** Paginate all Shopify collections (custom + smart) for product multi-select. */
export async function fetchShopifyCollectionOptions(): Promise<ShopifyCollectionOption[]> {
  const out: ShopifyCollectionOption[] = []
  const seen = new Set<string>()
  let cursor: string | null = null
  let hasNextPage = true

  while (hasNextPage) {
    const data: CollectionsResponse = await runShopifyGraphql<CollectionsResponse>(COLLECTIONS_QUERY, {
      cursor,
    })
    const edges = data.collections?.edges ?? []
    for (const edge of edges) {
      const node = edge?.node
      const handle = String(node?.handle ?? '').trim()
      const id = String(node?.id ?? '').trim()
      if (!handle || !id || seen.has(handle)) continue
      seen.add(handle)
      out.push({
        id,
        handle,
        title: String(node?.title ?? '').trim() || handle,
      })
    }
    hasNextPage = Boolean(data.collections?.pageInfo?.hasNextPage)
    cursor = data.collections?.pageInfo?.endCursor ?? null
    if (hasNextPage && !cursor) break
  }

  out.sort((a, b) => a.title.localeCompare(b.title) || a.handle.localeCompare(b.handle))
  return out
}
