import {
  fetchPosStockItems,
  invalidatePosStockCache,
  patchPosStockAvailableCache,
  patchPosStockCache,
  persistPosStockShopifyPatches,
  type PosStockItem,
} from './posStock'

export const POS_STOCK_SHOPIFY_STATUSES = [
  'on_shopify',
  'draft_on_shopify',
  'archived_on_shopify',
  'not_on_shopify',
  'no_sku',
] as const

export type PosStockShopifyStatus = (typeof POS_STOCK_SHOPIFY_STATUSES)[number]

export type PosStockShopifyStatusUpdate = {
  id: string
  shopify_status: string
  shopify_quantity: number | null
  shopify_available_quantity: number | null
  shopify_committed_quantity: number | null
  shopify_checked_at: string
}

export type VerifyPosStockShopifyResult = {
  checked: number
  onShopify: number
  notOnShopify: number
  noSku: number
  draftOnShopify: number
  archivedOnShopify: number
  shopifySkuCount: number
  updates: PosStockShopifyStatusUpdate[]
  demo?: true
}

export function formatPosStockShopifyStatus(status: string | null | undefined): {
  label: string
  badgeClass: string
} {
  switch (status) {
    case 'on_shopify':
      return {
        label: 'On Shopify',
        badgeClass:
          'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
      }
    case 'draft_on_shopify':
      return {
        label: 'Draft',
        badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
      }
    case 'archived_on_shopify':
      return {
        label: 'Archived',
        badgeClass: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
      }
    case 'not_on_shopify':
      return {
        label: 'Not on Shopify',
        badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
      }
    case 'no_sku':
      return {
        label: 'No SKU',
        badgeClass: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400',
      }
    default:
      return {
        label: 'Not checked',
        badgeClass: 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
      }
  }
}

function filterItems(items: PosStockItem[], ids?: string[]): PosStockItem[] {
  if (!ids || ids.length === 0) return items
  const set = new Set(ids)
  return items.filter((item) => set.has(item.id))
}

/** Demo Mode: mock verify — keeps existing statuses or sets not_on_shopify / no_sku. */
export async function verifyPosStockWithShopify(input?: {
  ids?: string[]
}): Promise<VerifyPosStockShopifyResult> {
  const items = filterItems(await fetchPosStockItems({ force: true }), input?.ids)
  const checkedAt = new Date().toISOString()
  const updates: PosStockShopifyStatusUpdate[] = items.map((item) => {
    const hasSku = Boolean(item.sku?.trim())
    const status = !hasSku
      ? 'no_sku'
      : item.shopify_status && item.shopify_status !== 'not_on_shopify'
        ? item.shopify_status
        : hasSku
          ? 'on_shopify'
          : 'not_on_shopify'
    return {
      id: item.id,
      shopify_status: status,
      shopify_quantity: status === 'no_sku' || status === 'not_on_shopify' ? null : item.quantity,
      shopify_available_quantity:
        status === 'no_sku' || status === 'not_on_shopify'
          ? null
          : item.shopify_available_quantity ?? item.quantity,
      shopify_committed_quantity:
        status === 'no_sku' || status === 'not_on_shopify'
          ? null
          : item.shopify_committed_quantity ?? 0,
      shopify_checked_at: checkedAt,
    }
  })

  persistPosStockShopifyPatches(updates)
  patchPosStockCache(updates)
  invalidatePosStockCache()

  return {
    checked: updates.length,
    onShopify: updates.filter((u) => u.shopify_status === 'on_shopify').length,
    notOnShopify: updates.filter((u) => u.shopify_status === 'not_on_shopify').length,
    noSku: updates.filter((u) => u.shopify_status === 'no_sku').length,
    draftOnShopify: updates.filter((u) => u.shopify_status === 'draft_on_shopify').length,
    archivedOnShopify: updates.filter((u) => u.shopify_status === 'archived_on_shopify').length,
    shopifySkuCount: updates.filter((u) => u.shopify_status === 'on_shopify').length,
    updates,
    demo: true,
  }
}

export type PushNetQtyToShopifyResult = {
  updated: number
  skippedNoSku: number
  skippedNoCommitted: number
  skippedNotOnShopify: number
  skippedNotActiveOnShopify: number
  updates: Array<{ id: string; shopify_available_quantity: number; shopify_checked_at: string }>
  demo?: true
}

/** Demo Mode: mock push net qty — updates local available quantity. */
export async function pushNetQtyToShopify(input?: {
  ids?: string[]
}): Promise<PushNetQtyToShopifyResult> {
  const items = filterItems(await fetchPosStockItems({ force: true }), input?.ids)
  const checkedAt = new Date().toISOString()
  const updates: PushNetQtyToShopifyResult['updates'] = []
  let skippedNoSku = 0
  let skippedNotOnShopify = 0

  for (const item of items) {
    if (!item.sku?.trim()) {
      skippedNoSku += 1
      continue
    }
    if (item.shopify_status === 'not_on_shopify' || item.shopify_status === 'no_sku') {
      skippedNotOnShopify += 1
      continue
    }
    // Active / Draft / Archived (or unchecked): overwrite Available with Net Qty.
    const available = Math.max(0, item.quantity - (item.shopify_committed_quantity ?? 0))
    updates.push({ id: item.id, shopify_available_quantity: available, shopify_checked_at: checkedAt })
  }

  persistPosStockShopifyPatches(updates)
  patchPosStockAvailableCache(updates)
  invalidatePosStockCache()

  return {
    updated: updates.length,
    skippedNoSku,
    skippedNoCommitted: 0,
    skippedNotOnShopify,
    skippedNotActiveOnShopify: 0,
    updates,
    demo: true,
  }
}

export type PushVariantDetailsFields = 'barcode' | 'prices' | 'all'

export type PushVariantDetailsToShopifyResult = {
  updated: number
  skippedNoSku: number
  skippedNoData: number
  skippedNotOnShopify: number
  skippedNotActiveOnShopify: number
  fields?: PushVariantDetailsFields
  ids: string[]
  demo?: true
}

/** Demo Mode: mock push variant details — no network. */
export async function pushVariantDetailsToShopify(input?: {
  ids?: string[]
  fields?: PushVariantDetailsFields
}): Promise<PushVariantDetailsToShopifyResult> {
  const fields = input?.fields ?? 'all'
  const items = filterItems(await fetchPosStockItems({ force: true }), input?.ids)
  const ids: string[] = []
  let skippedNoSku = 0
  let skippedNoData = 0
  let skippedNotOnShopify = 0

  for (const item of items) {
    if (!item.sku?.trim()) {
      skippedNoSku += 1
      continue
    }
    if (item.shopify_status === 'not_on_shopify' || item.shopify_status === 'no_sku') {
      skippedNotOnShopify += 1
      continue
    }
    if (fields === 'barcode' && !item.barcode?.trim()) {
      skippedNoData += 1
      continue
    }
    if (
      fields === 'prices' &&
      (item.base_price === null || item.base_price === undefined) &&
      (item.sale_price === null || item.sale_price === undefined)
    ) {
      skippedNoData += 1
      continue
    }
    ids.push(item.id)
  }

  return {
    updated: ids.length,
    skippedNoSku,
    skippedNoData,
    skippedNotOnShopify,
    skippedNotActiveOnShopify: 0,
    fields,
    ids,
    demo: true,
  }
}

export async function pushBarcodeToShopify(input?: {
  ids?: string[]
}): Promise<PushVariantDetailsToShopifyResult> {
  return pushVariantDetailsToShopify({ ...input, fields: 'barcode' })
}

export async function pushPricesToShopify(input?: {
  ids?: string[]
}): Promise<PushVariantDetailsToShopifyResult> {
  return pushVariantDetailsToShopify({ ...input, fields: 'prices' })
}
