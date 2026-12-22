import {
  fetchPosStockItems,
  invalidatePosStockCache,
  patchPosStockAvailableCache,
  patchPosStockCache,
  persistPosStockShopifyPatches,
  type PosStockItem,
} from './posStock'
import { listDemoShopifyStores, type ShopifyStoreRow } from '@/lib/shopifyStores'
import { resolveStoreForPosBrand } from '@/lib/shopifyBrandMatch'

export const POS_STOCK_SHOPIFY_STATUSES = [
  'on_shopify',
  'draft_on_shopify',
  'archived_on_shopify',
  'not_on_shopify',
  'brand_mismatch',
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
  brandMismatch: number
  skippedUnmatchedBrand: number
  shopifySkuCount: number
  updates: PosStockShopifyStatusUpdate[]
  storeName?: string
  storeDomain?: string
  stores?: Array<{ storeName: string; storeDomain: string; checked: number; brands: string[] }>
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
          'bg-emerald-200 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-50',
      }
    case 'draft_on_shopify':
      return {
        label: 'Draft',
        badgeClass: 'bg-amber-200 text-amber-950 dark:bg-amber-900 dark:text-amber-50',
      }
    case 'archived_on_shopify':
      return {
        label: 'Archived',
        badgeClass: 'bg-gray-200 text-gray-900 dark:bg-gray-600 dark:text-gray-50',
      }
    case 'not_on_shopify':
      return {
        label: 'Not on Shopify',
        badgeClass: 'bg-red-200 text-red-950 dark:bg-red-900 dark:text-red-50',
      }
    case 'brand_mismatch':
      return {
        label: 'Brand mismatch',
        badgeClass: 'bg-orange-200 text-orange-950 dark:bg-orange-900 dark:text-orange-50',
      }
    case 'no_sku':
      return {
        label: 'No SKU',
        badgeClass: 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-100',
      }
    default:
      return {
        label: 'Not checked',
        badgeClass: 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-200',
      }
  }
}

function filterItems(items: PosStockItem[], ids?: string[]): PosStockItem[] {
  if (!ids || ids.length === 0) return items
  const set = new Set(ids)
  return items.filter((item) => set.has(item.id))
}

function requireDemoStores(): ShopifyStoreRow[] {
  const stores = listDemoShopifyStores()
  if (stores.length === 0) {
    throw new Error('Connect a Shopify store in Settings → Shopify Stores first.')
  }
  return stores
}

function groupDemoItemsByBrandStore(items: PosStockItem[], stores: ShopifyStoreRow[]) {
  const matched: PosStockItem[] = []
  const unmatched: PosStockItem[] = []
  const storeNames = new Set<string>()
  const storeSummaries: Array<{ storeName: string; storeDomain: string; checked: number; brands: string[] }> = []
  const byStore = new Map<string, { store: ShopifyStoreRow; items: PosStockItem[] }>()

  for (const item of items) {
    const store = resolveStoreForPosBrand(item.brand, stores)
    if (!store) {
      unmatched.push(item)
      continue
    }
    const current = byStore.get(store.id) ?? { store, items: [] }
    current.items.push(item)
    byStore.set(store.id, current)
  }

  for (const group of byStore.values()) {
    matched.push(...group.items)
    storeNames.add(group.store.shop_name || group.store.domain)
    storeSummaries.push({
      storeName: group.store.shop_name || group.store.domain,
      storeDomain: group.store.domain,
      checked: group.items.length,
      brands: [...new Set(group.items.map((item) => String(item.brand ?? '').trim()).filter(Boolean))],
    })
  }

  return { matched, unmatched, storeNames: [...storeNames], storeSummaries }
}

/** Demo Mode: mock verify — routes each row by Brand, then keeps existing statuses or sets not_on_shopify / no_sku. */
export async function verifyPosStockWithShopify(input: {
  ids?: string[]
  storeId?: string
} = {}): Promise<VerifyPosStockShopifyResult> {
  const stores = requireDemoStores()
  const items = filterItems(await fetchPosStockItems({ force: true }), input.ids)
  const { matched, unmatched, storeNames, storeSummaries } = groupDemoItemsByBrandStore(items, stores)
  const checkedAt = new Date().toISOString()
  const updates: PosStockShopifyStatusUpdate[] = matched.map((item) => {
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
    brandMismatch: updates.filter((u) => u.shopify_status === 'brand_mismatch').length,
    skippedUnmatchedBrand: unmatched.length,
    shopifySkuCount: updates.filter((u) => u.shopify_status === 'on_shopify').length,
    updates,
    storeName: storeNames.join(', '),
    stores: storeSummaries,
    demo: true,
  }
}

export type PushNetQtyToShopifyResult = {
  updated: number
  skippedNoSku: number
  skippedNoCommitted: number
  skippedNotOnShopify: number
  skippedNotActiveOnShopify: number
  skippedUnmatchedBrand?: number
  updates: Array<{ id: string; shopify_available_quantity: number; shopify_checked_at: string }>
  storeName?: string
  storeDomain?: string
  demo?: true
}

/** Demo Mode: mock push net qty — updates local available quantity for Brand-matched rows. */
export async function pushNetQtyToShopify(input: {
  ids?: string[]
  storeId?: string
} = {}): Promise<PushNetQtyToShopifyResult> {
  const stores = requireDemoStores()
  const items = filterItems(await fetchPosStockItems({ force: true }), input.ids)
  const { matched, unmatched, storeNames } = groupDemoItemsByBrandStore(items, stores)
  const checkedAt = new Date().toISOString()
  const updates: PushNetQtyToShopifyResult['updates'] = []
  let skippedNoSku = 0
  let skippedNotOnShopify = 0

  for (const item of matched) {
    if (!item.sku?.trim()) {
      skippedNoSku += 1
      continue
    }
    if (item.shopify_status === 'not_on_shopify' || item.shopify_status === 'no_sku') {
      skippedNotOnShopify += 1
      continue
    }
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
    skippedUnmatchedBrand: unmatched.length,
    updates,
    storeName: storeNames.join(', '),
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
  skippedUnmatchedBrand?: number
  fields?: PushVariantDetailsFields
  ids: string[]
  storeName?: string
  storeDomain?: string
  demo?: true
}

/** Demo Mode: mock push variant details — no network. */
export async function pushVariantDetailsToShopify(input: {
  ids?: string[]
  fields?: PushVariantDetailsFields
  storeId?: string
} = {}): Promise<PushVariantDetailsToShopifyResult> {
  const stores = requireDemoStores()
  const fields = input.fields ?? 'all'
  const items = filterItems(await fetchPosStockItems({ force: true }), input.ids)
  const { matched, unmatched, storeNames } = groupDemoItemsByBrandStore(items, stores)
  const ids: string[] = []
  let skippedNoSku = 0
  let skippedNoData = 0
  let skippedNotOnShopify = 0

  for (const item of matched) {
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
    skippedUnmatchedBrand: unmatched.length,
    fields,
    ids,
    storeName: storeNames.join(', '),
    demo: true,
  }
}

export async function pushBarcodeToShopify(input: {
  ids?: string[]
  storeId?: string
} = {}): Promise<PushVariantDetailsToShopifyResult> {
  return pushVariantDetailsToShopify({ ...input, fields: 'barcode' })
}

export async function pushPricesToShopify(input: {
  ids?: string[]
  storeId?: string
} = {}): Promise<PushVariantDetailsToShopifyResult> {
  return pushVariantDetailsToShopify({ ...input, fields: 'prices' })
}
