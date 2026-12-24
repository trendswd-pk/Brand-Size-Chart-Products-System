import { getShopifyAccessToken } from '@/lib/shopify'
import { resolveShopifyStoreDomain } from '@/lib/shopifyStoresServer'

const SHOPIFY_API_VERSION = '2024-10'

export type ShopifyProductOption = {
  id: string
  title: string
  handle: string
  status: string
}

export type ShopifyProductWithCollections = ShopifyProductOption & {
  collection_handles: string[]
}

const PRODUCTS_SEARCH_QUERY = `
  query ShopifyProductsSearch($query: String, $cursor: String) {
    products(first: 50, after: $cursor, query: $query, sortKey: TITLE) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          title
          handle
          status
        }
      }
    }
  }
`

type ProductsSearchResponse = {
  products?: {
    pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }
    edges?: Array<{
      node?: {
        id?: string | null
        title?: string | null
        handle?: string | null
        status?: string | null
      } | null
    } | null>
  }
}

async function runShopifyGraphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const store = await resolveShopifyStoreDomain()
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

function buildProductSearchQuery(raw: string): string | undefined {
  const q = raw.trim()
  if (!q) return undefined
  // Prefer title/handle match; Shopify product search supports query syntax.
  const escaped = q.replace(/"/g, '\\"')
  return `title:*${escaped}* OR handle:*${escaped}*`
}

/** Search Shopify catalog products for size-chart metafield targeting. */
export async function fetchShopifyProductOptions(search = ''): Promise<ShopifyProductOption[]> {
  const out: ShopifyProductOption[] = []
  let cursor: string | null = null
  let pages = 0
  const query = buildProductSearchQuery(search)

  while (pages < 4) {
    pages += 1
    const data: ProductsSearchResponse = await runShopifyGraphql<ProductsSearchResponse>(
      PRODUCTS_SEARCH_QUERY,
      {
        query: query ?? null,
        cursor,
      }
    )
    for (const edge of data.products?.edges ?? []) {
      const node = edge?.node
      const id = String(node?.id ?? '').trim()
      if (!id) continue
      out.push({
        id,
        title: String(node?.title ?? '').trim() || id,
        handle: String(node?.handle ?? '').trim(),
        status: String(node?.status ?? '').trim() || 'UNKNOWN',
      })
    }
    const hasNextPage = Boolean(data.products?.pageInfo?.hasNextPage)
    const endCursor = data.products?.pageInfo?.endCursor ?? null
    if (!hasNextPage || !endCursor) break
    // Without a search term, one page (50) is enough for the picker.
    if (!query) break
    cursor = endCursor
  }

  return out
}

const PRODUCTS_WITH_COLLECTIONS_QUERY = `
  query ShopifyProductsWithCollections($query: String, $cursor: String) {
    products(first: 25, after: $cursor, query: $query, sortKey: UPDATED_AT, reverse: true) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          title
          handle
          status
          collections(first: 50) {
            edges {
              node {
                handle
                title
              }
            }
          }
        }
      }
    }
  }
`

type ProductsWithCollectionsResponse = {
  products?: {
    pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }
    edges?: Array<{
      node?: {
        id?: string | null
        title?: string | null
        handle?: string | null
        status?: string | null
        collections?: {
          edges?: Array<{
            node?: { handle?: string | null; title?: string | null } | null
          } | null>
        } | null
      } | null
    } | null>
  }
}

/**
 * Search Shopify products and return those that already have custom collections,
 * for copying collection handles into Products Details.
 */
export async function fetchShopifyProductsWithCollections(
  search = ''
): Promise<ShopifyProductWithCollections[]> {
  const q = search.trim()
  if (!q) return []

  const out: ShopifyProductWithCollections[] = []
  let cursor: string | null = null
  let pages = 0
  const query = buildProductSearchQuery(q)

  while (pages < 3) {
    pages += 1
    const data: ProductsWithCollectionsResponse = await runShopifyGraphql<ProductsWithCollectionsResponse>(
      PRODUCTS_WITH_COLLECTIONS_QUERY,
      {
        query: query ?? null,
        cursor,
      }
    )

    for (const edge of data.products?.edges ?? []) {
      const node = edge?.node
      const id = String(node?.id ?? '').trim()
      if (!id) continue
      const handles: string[] = []
      const seen = new Set<string>()
      for (const collectionEdge of node?.collections?.edges ?? []) {
        const handle = String(collectionEdge?.node?.handle ?? '')
          .trim()
          .toLowerCase()
        if (!handle || seen.has(handle)) continue
        seen.add(handle)
        handles.push(handle)
      }
      if (handles.length === 0) continue
      out.push({
        id,
        title: String(node?.title ?? '').trim() || id,
        handle: String(node?.handle ?? '').trim(),
        status: String(node?.status ?? '').trim() || 'UNKNOWN',
        collection_handles: handles,
      })
    }

    const hasNextPage = Boolean(data.products?.pageInfo?.hasNextPage)
    const endCursor = data.products?.pageInfo?.endCursor ?? null
    if (!hasNextPage || !endCursor) break
    cursor = endCursor
  }

  return out
}

export type ShopifyProductImage = {
  url: string
  title: string
}

export type ShopifyProductImages = {
  title: string
  handle: string
  images: ShopifyProductImage[]
}

const PRODUCT_IMAGES_BY_HANDLE_QUERY = `
  query ShopifyProductImagesByHandle($handle: String!) {
    productByHandle(handle: $handle) {
      title
      handle
      images(first: 50) {
        edges {
          node {
            url
            altText
          }
        }
      }
    }
  }
`

const PRODUCT_IMAGES_BY_SKU_QUERY = `
  query ShopifyProductImagesBySku($query: String!) {
    productVariants(first: 20, query: $query) {
      edges {
        node {
          sku
          product {
            title
            handle
            images(first: 50) {
              edges {
                node {
                  url
                  altText
                }
              }
            }
          }
        }
      }
    }
  }
`

type ShopifyImageNode = {
  url?: string | null
  altText?: string | null
}

type ShopifyProductImagesNode = {
  title?: string | null
  handle?: string | null
  images?: {
    edges?: Array<{ node?: ShopifyImageNode | null } | null> | null
  } | null
}

function mapShopifyProductImages(node: ShopifyProductImagesNode | null | undefined): ShopifyProductImages | null {
  const handle = String(node?.handle ?? '').trim()
  const title = String(node?.title ?? '').trim()
  if (!handle) return null
  const images: ShopifyProductImage[] = []
  const seen = new Set<string>()
  for (const edge of node?.images?.edges ?? []) {
    const url = String(edge?.node?.url ?? '').trim()
    if (!url || seen.has(url)) continue
    seen.add(url)
    const alt = String(edge?.node?.altText ?? '').trim()
    images.push({
      url,
      title: alt || `${title || handle} ${images.length + 1}`,
    })
  }
  return { title: title || handle, handle, images }
}

/** Load every image for the Shopify product that uses this handle. */
export async function fetchShopifyProductImagesByHandle(handle: string): Promise<ShopifyProductImages | null> {
  const needle = handle.trim()
  if (!needle) return null
  const data = await runShopifyGraphql<{ productByHandle?: ShopifyProductImagesNode | null }>(
    PRODUCT_IMAGES_BY_HANDLE_QUERY,
    { handle: needle }
  )
  return mapShopifyProductImages(data.productByHandle)
}

/** Fallback when the live Shopify handle differs: match variants whose SKU starts with the Item Code. */
export async function fetchShopifyProductImagesByItemCode(itemCode: string): Promise<ShopifyProductImages | null> {
  const needle = itemCode.trim()
  if (!needle) return null
  const escaped = needle.replace(/"/g, '\\"')
  const data = await runShopifyGraphql<{
    productVariants?: {
      edges?: Array<{
        node?: {
          sku?: string | null
          product?: ShopifyProductImagesNode | null
        } | null
      } | null>
    } | null
  }>(PRODUCT_IMAGES_BY_SKU_QUERY, { query: `sku:${escaped}*` })

  const matches = new Map<string, ShopifyProductImagesNode>()
  for (const edge of data.productVariants?.edges ?? []) {
    const sku = String(edge?.node?.sku ?? '').trim()
    const product = edge?.node?.product
    const handle = String(product?.handle ?? '').trim()
    if (!sku || !handle) continue
    if (sku.toLowerCase() !== needle.toLowerCase() && !sku.toLowerCase().startsWith(`${needle.toLowerCase()}-`)) {
      continue
    }
    matches.set(handle, product ?? {})
  }
  if (matches.size !== 1) return null
  return mapShopifyProductImages([...matches.values()][0])
}
