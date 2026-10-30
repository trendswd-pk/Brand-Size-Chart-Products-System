import { getShopifyAccessToken, normalizeShopifySku } from '@/lib/shopify'

const SHOPIFY_API_VERSION = '2024-10'
const VARIANT_BULK_CHUNK_SIZE = 50

/** Include Active, Draft, and Archived so barcode/price push works for any product status. */
const SHOPIFY_VARIANTS_STATUS_QUERY =
  '(product_status:active OR product_status:draft OR product_status:archived)'

const VARIANTS_DETAILS_QUERY = `
  query ProductVariantsDetails($cursor: String, $query: String) {
    productVariants(first: 250, after: $cursor, query: $query) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          sku
          product {
            id
            status
          }
        }
      }
    }
  }
`

export type ShopifyVariantPushFields = 'barcode' | 'prices' | 'all'

const PRODUCT_VARIANTS_BULK_UPDATE_MUTATION = `
  mutation ProductVariantsBulkUpdate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(productId: $productId, variants: $variants) {
      productVariants {
        id
      }
      userErrors {
        field
        message
      }
    }
  }
`

type VariantDetailsNode = {
  id?: string | null
  sku?: string | null
  product?: { id?: string | null; status?: string | null }
}

type ProductVariantsDetailsResponse = {
  productVariants?: {
    pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }
    edges?: Array<{ node?: VariantDetailsNode }>
  }
}

type ProductVariantsBulkUpdateResponse = {
  productVariantsBulkUpdate?: {
    userErrors?: Array<{ field?: string[] | null; message?: string | null }>
  }
}

export type ShopifySkuVariantTarget = {
  variantId: string
  productId: string
}

export type ShopifySkuVariantIndex = Map<string, ShopifySkuVariantTarget>

export type ShopifyVariantDetailsInput = {
  id: string
  barcode?: string
  price?: string
  compareAtPrice?: string
}

export type ShopifyVariantDetailsRow = {
  barcode: string
  base_price: number | null
  sale_price: number | null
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
    throw new Error(payload.errors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify GraphQL error.')
  }

  if (!payload.data) {
    throw new Error('Shopify GraphQL returned no data.')
  }

  return payload.data
}

export function formatShopifyVariantPrice(value: number | null | undefined): string | undefined {
  if (value === null || value === undefined || !Number.isFinite(value) || value < 0) return undefined
  return (Math.round(value * 100) / 100).toFixed(2)
}

export function buildShopifyVariantDetailsInput(
  target: ShopifySkuVariantTarget,
  row: ShopifyVariantDetailsRow,
  fields: ShopifyVariantPushFields = 'all'
): ShopifyVariantDetailsInput | null {
  const input: ShopifyVariantDetailsInput = { id: target.variantId }
  let hasUpdate = false

  if (fields === 'barcode' || fields === 'all') {
    const barcode = String(row.barcode ?? '').trim()
    if (barcode) {
      input.barcode = barcode
      hasUpdate = true
    }
  }

  if (fields === 'prices' || fields === 'all') {
    const compareAtPrice = formatShopifyVariantPrice(row.base_price)
    if (compareAtPrice !== undefined) {
      input.compareAtPrice = compareAtPrice
      hasUpdate = true
    }

    const price = formatShopifyVariantPrice(row.sale_price)
    if (price !== undefined) {
      input.price = price
      hasUpdate = true
    }
  }

  return hasUpdate ? input : null
}

function preferActiveVariantTarget(
  existing: ShopifySkuVariantTarget | undefined,
  next: ShopifySkuVariantTarget,
  status: string
): ShopifySkuVariantTarget {
  if (!existing) return next
  if (status === 'ACTIVE') return next
  return existing
}

export async function fetchShopifySkuVariantIndex(): Promise<ShopifySkuVariantIndex> {
  const index: ShopifySkuVariantIndex = new Map()
  let cursor: string | null = null

  while (true) {
    const data: ProductVariantsDetailsResponse = await runShopifyGraphql<ProductVariantsDetailsResponse>(
      VARIANTS_DETAILS_QUERY,
      { cursor, query: SHOPIFY_VARIANTS_STATUS_QUERY }
    )

    const connection = data.productVariants
    const edges = connection?.edges ?? []

    for (const edge of edges) {
      const sku = normalizeShopifySku(edge.node?.sku)
      const variantId = edge.node?.id
      const productId = edge.node?.product?.id
      if (!sku || !variantId || !productId) continue

      const status = String(edge.node?.product?.status ?? 'ACTIVE').toUpperCase()
      index.set(sku, preferActiveVariantTarget(index.get(sku), { variantId, productId }, status))
    }

    if (!connection?.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor ?? null
    if (!cursor) break
  }

  return index
}

export async function updateShopifyVariantDetailsByProduct(
  updatesByProduct: Map<string, ShopifyVariantDetailsInput[]>
): Promise<void> {
  if (updatesByProduct.size === 0) return

  for (const [productId, variants] of updatesByProduct) {
    for (let i = 0; i < variants.length; i += VARIANT_BULK_CHUNK_SIZE) {
      const chunk = variants.slice(i, i + VARIANT_BULK_CHUNK_SIZE)
      const data: ProductVariantsBulkUpdateResponse = await runShopifyGraphql<ProductVariantsBulkUpdateResponse>(
        PRODUCT_VARIANTS_BULK_UPDATE_MUTATION,
        { productId, variants: chunk }
      )

      const userErrors = data.productVariantsBulkUpdate?.userErrors ?? []
      if (userErrors.length > 0) {
        throw new Error(userErrors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify variant update failed.')
      }
    }
  }
}
