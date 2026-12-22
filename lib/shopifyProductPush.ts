import { parseCollectionHandles, type ProductDetail } from '@/lib/productDetails'
import type { ProductVariantRow } from '@/lib/productVariants'
import { getShopifyAccessToken } from '@/lib/shopify'
import { getResolvedShopifyStoreDomainSync } from '@/lib/shopifyStores'
import { getShopifyStoreContextDomain } from '@/lib/shopifyStoreContext'
import { resolveShopifyStoreDomain } from '@/lib/shopifyStoresServer'
import {
  formatShopifyExportPrice,
  productHasShopifySizeOption,
  productToShopifyHandle,
  SHOPIFY_PRODUCT_CATEGORY_GID,
  SHOPIFY_PRODUCT_CREATE_STATUS,
  SHOPIFY_PRODUCT_VENDOR,
} from '@/lib/productShopifyExport'
import {
  attachSizeChartImageMetafield,
  type ShopifySizeChartImageInput,
} from '@/lib/shopifySizeChartMetafield'

const SHOPIFY_API_VERSION = '2024-10'

const PRODUCT_BY_HANDLE_QUERY = `
  query ProductByHandle($handle: String!) {
    productByHandle(handle: $handle) {
      id
      handle
    }
  }
`

const PRIMARY_LOCATION_QUERY = `
  query ShopifyPrimaryLocation {
    locations(first: 1) {
      edges {
        node {
          id
        }
      }
    }
  }
`

const PRODUCT_SET_MUTATION = `
  mutation ProductSet($input: ProductSetInput!) {
    productSet(input: $input) {
      product {
        id
        handle
        title
      }
      userErrors {
        field
        message
      }
    }
  }
`

const COLLECTION_BY_HANDLE_QUERY = `
  query CollectionByHandle($handle: String!) {
    collectionByHandle(handle: $handle) {
      id
      handle
      title
    }
  }
`

const PRODUCT_UPDATE_MUTATION = `
  mutation ProductUpdate($product: ProductUpdateInput!) {
    productUpdate(product: $product) {
      product {
        id
      }
      userErrors {
        field
        message
      }
    }
  }
`

const PUBLICATIONS_QUERY = `
  query ShopifyPublications($cursor: String) {
    publications(first: 50, after: $cursor) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          name
        }
      }
    }
  }
`

const PUBLISHABLE_PUBLISH_MUTATION = `
  mutation PublishablePublish($id: ID!, $input: [PublicationInput!]!) {
    publishablePublish(id: $id, input: $input) {
      publishable {
        ... on Product {
          id
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`

type ProductByHandleResponse = {
  productByHandle?: { id?: string | null; handle?: string | null } | null
}

type PrimaryLocationResponse = {
  locations?: {
    edges?: Array<{ node?: { id?: string | null } | null }>
  }
}

type ProductSetResponse = {
  productSet?: {
    product?: { id?: string | null; handle?: string | null; title?: string | null }
    userErrors?: Array<{ field?: string[] | null; message?: string | null }>
  }
}

export type ShopifyProductCreateResult = {
  productId: string
  handle: string
  title: string
  adminUrl: string
  sizeChartMetafield?: 'set' | 'skipped' | 'failed'
  sizeChartImageUrl?: string | null
  sizeChartWarning?: string
  collectionsJoined?: string[]
  collectionsMissing?: string[]
  collectionsWarning?: string
  /** Sales-channel publication names the product was enabled on (product stays DRAFT). */
  publicationsEnabled?: string[]
  publicationsWarning?: string
  productStatus?: string
  sizeChartStatus?: string | null
  storeName?: string
  storeDomain?: string
}

type CollectionByHandleResponse = {
  collectionByHandle?: { id?: string | null; handle?: string | null; title?: string | null } | null
}

type ProductUpdateResponse = {
  productUpdate?: {
    product?: { id?: string | null } | null
    userErrors?: Array<{ field?: string[] | null; message?: string | null }>
  }
}

type PublicationsResponse = {
  publications?: {
    pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }
    edges?: Array<{
      node?: { id?: string | null; name?: string | null } | null
    } | null>
  }
}

type PublishablePublishResponse = {
  publishablePublish?: {
    publishable?: { id?: string | null } | null
    userErrors?: Array<{ field?: string[] | null; message?: string | null }>
  }
}

const cachedPrimaryLocationIdByStore = new Map<string, string>()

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
    throw new Error(payload.errors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify GraphQL error.')
  }

  if (!payload.data) {
    throw new Error('Shopify GraphQL returned no data.')
  }

  return payload.data
}

function shopifyProductAdminUrl(productId: string): string {
  const store = getShopifyStoreContextDomain() || getResolvedShopifyStoreDomainSync()
  const numeric = productId.split('/').pop()
  return `https://${store}/admin/products/${numeric}`
}

function uniqueOptionValues(rows: ProductVariantRow[], field: 'color' | 'size'): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const row of rows) {
    const value = field === 'color' ? row.color.trim() : row.size.trim()
    if (!value) continue
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out
}

function resolveVariantPrices(product: ProductDetail, variant: ProductVariantRow): { sale: string; retail: string } {
  const sale =
    variant.sale_price.trim() !== ''
      ? variant.sale_price.trim()
      : product.sale_price !== null
        ? formatShopifyExportPrice(product.sale_price)
        : ''
  const retail =
    variant.retail_price.trim() !== ''
      ? variant.retail_price.trim()
      : product.retail_price !== null
        ? formatShopifyExportPrice(product.retail_price)
        : ''
  return { sale, retail }
}

function parseVariantQuantity(raw: string): number {
  const value = Number(String(raw ?? '').trim())
  if (!Number.isFinite(value) || value < 0) return 0
  return Math.trunc(value)
}

function buildInventoryItemInput(variantGrams: number | null): Record<string, unknown> {
  const input: Record<string, unknown> = { tracked: true }
  if (variantGrams !== null && Number.isFinite(variantGrams) && variantGrams >= 0) {
    input.measurement = {
      weight: {
        value: variantGrams,
        unit: 'GRAMS',
      },
    }
  }
  return input
}

function buildVariantSetInput(
  product: ProductDetail,
  variant: ProductVariantRow,
  hasSizeOption: boolean,
  locationId: string
): Record<string, unknown> {
  const { sale, retail } = resolveVariantPrices(product, variant)
  const price = formatShopifyExportPrice(sale) || '0.00'
  const compareAtPrice = formatShopifyExportPrice(retail)
  const optionValues: Array<{ optionName: string; name: string }> = [{ optionName: 'Color', name: variant.color.trim() }]
  if (hasSizeOption && variant.size.trim()) {
    optionValues.push({ optionName: 'Size', name: variant.size.trim() })
  }

  const input: Record<string, unknown> = {
    optionValues,
    sku: variant.sku.trim(),
    price,
    inventoryPolicy: 'DENY',
    taxable: false,
    inventoryItem: buildInventoryItemInput(product.variant_grams),
    inventoryQuantities: [
      {
        locationId,
        name: 'available',
        quantity: parseVariantQuantity(variant.quantity),
      },
    ],
  }

  const barcode = String(variant.barcode ?? '').trim()
  if (barcode) input.barcode = barcode
  if (compareAtPrice) input.compareAtPrice = compareAtPrice

  return input
}

function buildDefaultVariantSetInput(product: ProductDetail, locationId: string): Record<string, unknown> {
  const price = formatShopifyExportPrice(product.sale_price) || '0.00'
  const compareAtPrice = formatShopifyExportPrice(product.retail_price)
  const input: Record<string, unknown> = {
    sku: product.item_code.trim(),
    price,
    inventoryPolicy: 'DENY',
    taxable: false,
    inventoryItem: buildInventoryItemInput(product.variant_grams),
    inventoryQuantities: [
      {
        locationId,
        name: 'available',
        quantity: 0,
      },
    ],
  }
  if (compareAtPrice) input.compareAtPrice = compareAtPrice
  return input
}

export function buildShopifyProductSetInput(product: ProductDetail, locationId: string): Record<string, unknown> {
  const handle = productToShopifyHandle(product.title, product.item_code)
  const tags = [product.category, product.stuff].map((value) => value.trim()).filter(Boolean)
  const variantRows = product.variants_data.rows
  const hasSizeOption = productHasShopifySizeOption(variantRows, product.variants_data.sizes)

  const input: Record<string, unknown> = {
    title: product.title.trim(),
    descriptionHtml: product.body_html || '',
    vendor: SHOPIFY_PRODUCT_VENDOR,
    productType: product.product_type.trim(),
    tags,
    status: SHOPIFY_PRODUCT_CREATE_STATUS,
    category: SHOPIFY_PRODUCT_CATEGORY_GID,
    handle,
  }

  if (variantRows.length === 0) {
    input.variants = [buildDefaultVariantSetInput(product, locationId)]
    return input
  }

  const colors = uniqueOptionValues(variantRows, 'color')
  const productOptions: Array<{ name: string; values: Array<{ name: string }> }> = [
    { name: 'Color', values: colors.map((name) => ({ name })) },
  ]
  if (hasSizeOption) {
    const sizes = uniqueOptionValues(variantRows, 'size')
    if (sizes.length > 0) {
      productOptions.push({ name: 'Size', values: sizes.map((name) => ({ name })) })
    }
  }

  input.productOptions = productOptions
  input.variants = variantRows.map((variant) => buildVariantSetInput(product, variant, hasSizeOption, locationId))
  return input
}

function normalizeShopifyLocationId(raw: string): string {
  const value = raw.trim()
  if (!value) return ''
  if (value.startsWith('gid://shopify/Location/')) return value
  if (/^\d+$/.test(value)) return `gid://shopify/Location/${value}`
  return value
}

function resolveConfiguredShopifyLocationId(): string | null {
  const fromEnv = normalizeShopifyLocationId(process.env.SHOPIFY_LOCATION_ID ?? '')
  return fromEnv || null
}

async function fetchPrimaryShopifyLocationId(): Promise<string> {
  const store = await resolveShopifyStoreDomain()
  const cached = cachedPrimaryLocationIdByStore.get(store)
  if (cached) return cached

  const configured = resolveConfiguredShopifyLocationId()
  if (configured && !getShopifyStoreContextDomain()) {
    cachedPrimaryLocationIdByStore.set(store, configured)
    return configured
  }

  try {
    const data: PrimaryLocationResponse = await runShopifyGraphql<PrimaryLocationResponse>(PRIMARY_LOCATION_QUERY)
    const locationId = data.locations?.edges?.[0]?.node?.id
    if (!locationId) throw new Error('No Shopify location found for inventory.')
    cachedPrimaryLocationIdByStore.set(store, locationId)
    return locationId
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (/access denied for locations field/i.test(message) || /ACCESS_DENIED/i.test(message)) {
      throw new Error(
        'Shopify denied access to locations. Enable the read_locations scope on your Shopify app (and write_inventory if needed), then reinstall/reauthorize the app — or set SHOPIFY_LOCATION_ID in .env.local to your location GID/numeric id (Settings → Locations in Shopify Admin).'
      )
    }
    throw err
  }
}

async function assertShopifyHandleAvailable(handle: string): Promise<void> {
  const data: ProductByHandleResponse = await runShopifyGraphql<ProductByHandleResponse>(PRODUCT_BY_HANDLE_QUERY, {
    handle,
  })
  if (data.productByHandle?.id) {
    throw new Error(`A Shopify product with handle "${handle}" already exists.`)
  }
}

async function resolveCollectionIdsByHandles(handles: string[]): Promise<{
  ids: string[]
  joined: string[]
  missing: string[]
}> {
  const ids: string[] = []
  const joined: string[] = []
  const missing: string[] = []

  for (const handle of handles) {
    try {
      const data = await runShopifyGraphql<CollectionByHandleResponse>(COLLECTION_BY_HANDLE_QUERY, { handle })
      const collectionId = data.collectionByHandle?.id
      if (!collectionId) {
        missing.push(handle)
        continue
      }
      ids.push(collectionId)
      joined.push(handle)
    } catch {
      missing.push(handle)
    }
  }

  return { ids, joined, missing }
}

async function joinProductCollections(productId: string, collectionIds: string[]): Promise<void> {
  if (collectionIds.length === 0) return

  const data = await runShopifyGraphql<ProductUpdateResponse>(PRODUCT_UPDATE_MUTATION, {
    product: {
      id: productId,
      collectionsToJoin: collectionIds,
    },
  })

  const userErrors = data.productUpdate?.userErrors ?? []
  if (userErrors.length > 0) {
    throw new Error(
      userErrors.map((entry) => entry.message).filter(Boolean).join(' ') ||
        'Failed to add product to Shopify collections.'
    )
  }
}

async function fetchShopifyPublicationIds(): Promise<Array<{ id: string; name: string }>> {
  const out: Array<{ id: string; name: string }> = []
  let cursor: string | null = null
  let pages = 0

  while (pages < 4) {
    pages += 1
    const data: PublicationsResponse = await runShopifyGraphql<PublicationsResponse>(
      PUBLICATIONS_QUERY,
      { cursor }
    )
    for (const edge of data.publications?.edges ?? []) {
      const id = String(edge?.node?.id ?? '').trim()
      if (!id) continue
      out.push({
        id,
        name: String(edge?.node?.name ?? '').trim() || id,
      })
    }
    const hasNextPage = Boolean(data.publications?.pageInfo?.hasNextPage)
    const endCursor: string | null = data.publications?.pageInfo?.endCursor ?? null
    if (!hasNextPage || !endCursor) break
    cursor = endCursor
  }

  return out
}

/**
 * Enable the product on all Shopify sales channels / catalogs (Publishing).
 * Product status stays DRAFT — channels are enabled but the product is not live until Active.
 */
async function publishProductToAllSalesChannels(productId: string): Promise<string[]> {
  const publications = await fetchShopifyPublicationIds()
  if (publications.length === 0) return []

  const data = await runShopifyGraphql<PublishablePublishResponse>(PUBLISHABLE_PUBLISH_MUTATION, {
    id: productId,
    input: publications.map((row) => ({ publicationId: row.id })),
  })

  const userErrors = data.publishablePublish?.userErrors ?? []
  if (userErrors.length > 0) {
    throw new Error(
      userErrors.map((entry) => entry.message).filter(Boolean).join(' ') ||
        'Failed to enable Shopify sales channels for the product.'
    )
  }

  return publications.map((row) => row.name)
}

export async function createShopifyProductFromDetail(
  product: ProductDetail,
  options?: { sizeChartImage?: ShopifySizeChartImageInput | null }
): Promise<ShopifyProductCreateResult> {
  const title = product.title.trim()
  if (!title) throw new Error('Product title is required.')

  const handle = productToShopifyHandle(product.title, product.item_code)
  await assertShopifyHandleAvailable(handle)

  const locationId = await fetchPrimaryShopifyLocationId()
  const input = buildShopifyProductSetInput(product, locationId)

  const data: ProductSetResponse = await runShopifyGraphql<ProductSetResponse>(PRODUCT_SET_MUTATION, { input })
  const userErrors = data.productSet?.userErrors ?? []
  if (userErrors.length > 0) {
    throw new Error(userErrors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify product create failed.')
  }

  const created = data.productSet?.product
  const productId = created?.id
  if (!productId) throw new Error('Shopify product create returned no product.')

  const result: ShopifyProductCreateResult = {
    productId,
    handle: created.handle ?? handle,
    title: created.title ?? title,
    adminUrl: shopifyProductAdminUrl(productId),
    sizeChartMetafield: 'skipped',
    collectionsJoined: [],
    collectionsMissing: [],
    publicationsEnabled: [],
  }

  // Keep status DRAFT (set in productSet input) but enable all sales channels / catalogs.
  try {
    result.publicationsEnabled = await publishProductToAllSalesChannels(productId)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (/access denied|ACCESS_DENIED|write_publications|read_publications/i.test(message)) {
      result.publicationsWarning =
        'Product was created as Draft, but sales channels could not be enabled. Add read_publications and write_publications on your Shopify app, then reinstall/reauthorize.'
    } else {
      result.publicationsWarning =
        err instanceof Error
          ? err.message
          : 'Product was created as Draft, but sales-channel publishing failed.'
    }
  }

  const collectionHandles = parseCollectionHandles(product.collection_handles)
  if (collectionHandles.length > 0) {
    try {
      const resolved = await resolveCollectionIdsByHandles(collectionHandles)
      result.collectionsJoined = resolved.joined
      result.collectionsMissing = resolved.missing
      if (resolved.ids.length > 0) {
        await joinProductCollections(productId, resolved.ids)
      }
      if (resolved.missing.length > 0) {
        result.collectionsWarning = `Collections not found in Shopify (create them first): ${resolved.missing.join(', ')}`
      }
    } catch (err) {
      result.collectionsWarning =
        err instanceof Error
          ? err.message
          : 'Product was created, but collection assignment failed.'
    }
  }

  const sizeChartImage = options?.sizeChartImage
  if (sizeChartImage?.base64) {
    try {
      const attached = await attachSizeChartImageMetafield({
        productId,
        image: {
          base64: sizeChartImage.base64,
          filename: sizeChartImage.filename,
          alt: sizeChartImage.alt || `${title} size chart`,
        },
      })
      result.sizeChartMetafield = 'set'
      result.sizeChartImageUrl = attached.imageUrl
    } catch (err) {
      result.sizeChartMetafield = 'failed'
      result.sizeChartWarning =
        err instanceof Error
          ? err.message
          : 'Product was created, but the size chart image metafield could not be set.'
    }
  }

  return result
}
