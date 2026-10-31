import { getShopifyAccessToken, normalizeShopifySku } from '@/lib/shopify'

const SHOPIFY_API_VERSION = '2024-10'
const INVENTORY_SET_CHUNK_SIZE = 50

/** Include Active, Draft, and Archived so Net Qty can be pushed for any product status. */
const SHOPIFY_VARIANTS_STATUS_QUERY =
  '(product_status:active OR product_status:draft OR product_status:archived)'

const VARIANTS_INVENTORY_QUERY = `
  query ProductVariantsInventory($cursor: String, $query: String) {
    productVariants(first: 250, after: $cursor, query: $query) {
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
          inventoryItem {
            id
            inventoryLevels(first: 50) {
              edges {
                node {
                  location {
                    id
                  }
                  quantities(names: ["on_hand", "available"]) {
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

const INVENTORY_SET_QUANTITIES_MUTATION = `
  mutation InventorySetQuantities($input: InventorySetQuantitiesInput!) {
    inventorySetQuantities(input: $input) {
      userErrors {
        field
        message
      }
    }
  }
`

type InventoryLevelNode = {
  location?: { id?: string | null } | null
  quantities?: Array<{ name?: string | null; quantity?: number | null }>
}

type VariantInventoryNode = {
  sku?: string | null
  product?: { status?: string | null }
  inventoryItem?: {
    id?: string | null
    inventoryLevels?: {
      edges?: Array<{ node?: InventoryLevelNode | null }>
    }
  }
}

export type ShopifyInventoryQuantityUpdate = {
  inventoryItemId: string
  locationId: string
  quantity: number
}

export type ShopifySkuInventoryTarget = {
  inventoryItemId: string
  levels: Array<{ locationId: string; onHandQuantity: number; availableQuantity: number }>
}

export type ShopifySkuInventoryIndex = Map<string, ShopifySkuInventoryTarget>

type ProductVariantsInventoryResponse = {
  productVariants?: {
    pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }
    edges?: Array<{ node?: VariantInventoryNode }>
  }
}

type InventorySetQuantitiesResponse = {
  inventorySetQuantities?: {
    userErrors?: Array<{ field?: string[] | null; message?: string | null }>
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
    throw new Error(payload.errors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify GraphQL error.')
  }

  if (!payload.data) {
    throw new Error('Shopify GraphQL returned no data.')
  }

  return payload.data
}

function readQuantity(
  quantities: Array<{ name?: string | null; quantity?: number | null }> | undefined,
  name: string
): number {
  const raw = quantities?.find((entry) => entry.name === name)?.quantity
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0
}

function buildInventoryTarget(node: VariantInventoryNode | undefined): ShopifySkuInventoryTarget | null {
  const inventoryItemId = node?.inventoryItem?.id
  if (!inventoryItemId) return null

  const levels = (node.inventoryItem?.inventoryLevels?.edges ?? [])
    .map((edge) => {
      const locationId = edge.node?.location?.id
      if (!locationId) return null
      const quantities = edge.node?.quantities
      const onHandQuantity = readQuantity(quantities, 'on_hand')
      const availableRaw = quantities?.find((entry) => entry.name === 'available')?.quantity
      const availableQuantity =
        typeof availableRaw === 'number' && Number.isFinite(availableRaw) ? availableRaw : onHandQuantity
      return {
        locationId,
        onHandQuantity,
        availableQuantity,
      }
    })
    .filter(
      (
        level
      ): level is { locationId: string; onHandQuantity: number; availableQuantity: number } => level !== null
    )

  if (levels.length === 0) return null
  return { inventoryItemId, levels }
}

export async function fetchShopifySkuInventoryIndex(): Promise<ShopifySkuInventoryIndex> {
  const index: ShopifySkuInventoryIndex = new Map()
  let cursor: string | null = null

  while (true) {
    const data: ProductVariantsInventoryResponse = await runShopifyGraphql<ProductVariantsInventoryResponse>(
      VARIANTS_INVENTORY_QUERY,
      { cursor, query: SHOPIFY_VARIANTS_STATUS_QUERY }
    )

    const connection = data.productVariants
    const edges = connection?.edges ?? []

    for (const edge of edges) {
      const sku = normalizeShopifySku(edge.node?.sku)
      if (!sku) continue

      const target = buildInventoryTarget(edge.node)
      if (!target) continue

      const existing = index.get(sku)
      if (!existing) {
        index.set(sku, target)
        continue
      }

      // Prefer keeping the first inventory item; merge location levels when SKU repeats.
      index.set(sku, {
        inventoryItemId: existing.inventoryItemId || target.inventoryItemId,
        levels: [...existing.levels, ...target.levels],
      })
    }

    if (!connection?.pageInfo?.hasNextPage) break
    cursor = connection.pageInfo.endCursor ?? null
    if (!cursor) break
  }

  return index
}

export function buildAvailableQuantityUpdates(
  target: ShopifySkuInventoryTarget,
  netQuantity: number
): ShopifyInventoryQuantityUpdate[] {
  const quantity = Math.max(0, Math.trunc(netQuantity))
  if (target.levels.length === 1) {
    return [
      {
        inventoryItemId: target.inventoryItemId,
        locationId: target.levels[0].locationId,
        quantity,
      },
    ]
  }

  const primary =
    target.levels.reduce((best, level) => (level.onHandQuantity > best.onHandQuantity ? level : best), target.levels[0]) ??
    target.levels[0]

  return target.levels.map((level) => ({
    inventoryItemId: target.inventoryItemId,
    locationId: level.locationId,
    quantity: level.locationId === primary.locationId ? quantity : 0,
  }))
}

/**
 * Add qty onto current Shopify Available (plus-only). Other locations keep their current available.
 * Used by STR Stock push — never overwrites down to a lower absolute stock.
 */
export function buildAdditiveAvailableQuantityUpdates(
  target: ShopifySkuInventoryTarget,
  addQuantity: number
): ShopifyInventoryQuantityUpdate[] {
  const add = Math.max(0, Math.trunc(addQuantity))
  if (add === 0 || target.levels.length === 0) return []

  if (target.levels.length === 1) {
    const level = target.levels[0]
    return [
      {
        inventoryItemId: target.inventoryItemId,
        locationId: level.locationId,
        quantity: Math.max(0, Math.trunc(level.availableQuantity) + add),
      },
    ]
  }

  const primary =
    target.levels.reduce((best, level) => (level.onHandQuantity > best.onHandQuantity ? level : best), target.levels[0]) ??
    target.levels[0]

  return target.levels.map((level) => ({
    inventoryItemId: target.inventoryItemId,
    locationId: level.locationId,
    quantity:
      level.locationId === primary.locationId
        ? Math.max(0, Math.trunc(level.availableQuantity) + add)
        : Math.max(0, Math.trunc(level.availableQuantity)),
  }))
}

export async function setShopifyAvailableQuantities(updates: ShopifyInventoryQuantityUpdate[]): Promise<void> {
  if (updates.length === 0) return

  for (let i = 0; i < updates.length; i += INVENTORY_SET_CHUNK_SIZE) {
    const chunk = updates.slice(i, i + INVENTORY_SET_CHUNK_SIZE)
    const data: InventorySetQuantitiesResponse = await runShopifyGraphql<InventorySetQuantitiesResponse>(
      INVENTORY_SET_QUANTITIES_MUTATION, {
      input: {
        name: 'available',
        reason: 'correction',
        ignoreCompareQuantity: true,
        quantities: chunk.map((entry) => ({
          inventoryItemId: entry.inventoryItemId,
          locationId: entry.locationId,
          quantity: entry.quantity,
        })),
      },
    })

    const userErrors = data.inventorySetQuantities?.userErrors ?? []
    if (userErrors.length > 0) {
      throw new Error(userErrors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify inventory update failed.')
    }
  }
}
