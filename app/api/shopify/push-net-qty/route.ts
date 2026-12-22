import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { normalizeShopifySku } from '@/lib/shopify'
import { calculatePosStockNetQty } from '@/lib/posStockTableColumns'
import {
  buildAvailableQuantityUpdates,
  fetchShopifySkuInventoryIndex,
  setShopifyAvailableQuantities,
  type ShopifyInventoryQuantityUpdate,
} from '@/lib/shopifyInventoryPush'
import { filterRowsByPosBrand, groupRowsByBrandStore } from '@/lib/posStockBrandStores'
import { shopifyStoreErrorStatus } from '@/lib/shopifyStoreAction'
import { runWithShopifyStoreDomain } from '@/lib/shopifyStoreContext'
import { listShopifyStoresServer } from '@/lib/shopifyStoresServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const POS_STOCK_PAGE_KEY = 'pos-stock'
const FETCH_PAGE_SIZE = 1000

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
}

function forbidden() {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: NO_STORE_HEADERS })
}

async function getSession(request: NextRequest) {
  const token = request.cookies.get(getCookieName())?.value
  if (!token) return null
  return verifySession(token)
}

async function canEditPosStock(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  if (role === 'viewer') return false
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_edit')
    .eq('user_id', userId)
    .eq('page_key', POS_STOCK_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_edit
}

type PosStockPushRow = {
  id: string
  sku: string | null
  brand: string | null
  quantity: number
  shopify_committed_quantity: number | null
  shopify_status: string | null
}

async function fetchPosStockRowsForPush(ids?: string[], brand?: string): Promise<PosStockPushRow[]> {
  const admin = getSupabaseAdmin()

  if (ids && ids.length > 0) {
    const all: PosStockPushRow[] = []
    const chunkSize = 500
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize)
      const { data, error } = await admin
        .from('pos_stock')
        .select('id, sku, brand, quantity, shopify_committed_quantity, shopify_status')
        .in('id', chunk)
      if (error) throw new Error(error.message)
      all.push(...((data ?? []) as PosStockPushRow[]))
    }
    return all
  }

  const all: PosStockPushRow[] = []
  let from = 0

  while (true) {
    let query = admin
      .from('pos_stock')
      .select('id, sku, brand, quantity, shopify_committed_quantity, shopify_status')
      .order('id', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)
    if (brand) query = query.ilike('brand', brand.replace(/[%_\\]/g, '\\$&'))
    const { data, error } = await query

    if (error) throw new Error(error.message)

    const batch = (data ?? []) as PosStockPushRow[]
    all.push(...batch)
    if (batch.length < FETCH_PAGE_SIZE) break
    from += FETCH_PAGE_SIZE
  }

  return all
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEditPosStock(session.userId, session.role))) return forbidden()

  let ids: string[] | undefined
  let brand = ''
  try {
    const body = (await request.json().catch(() => ({}))) as { ids?: string[]; brand?: string }
    if (Array.isArray(body.ids) && body.ids.length > 0) {
      ids = body.ids.filter((id) => typeof id === 'string' && id.trim())
    }
    brand = typeof body.brand === 'string' ? body.brand.trim() : ''
  } catch {
    ids = undefined
    brand = ''
  }

  try {
    if (!brand && !(ids && ids.length === 1)) {
      throw new Error('Select a Brand before pushing to Shopify.')
    }
    const stores = await listShopifyStoresServer()
    if (stores.length === 0) {
      throw new Error('Connect a Shopify store in Settings → Shopify Stores first.')
    }
    const rows = filterRowsByPosBrand(await fetchPosStockRowsForPush(ids, brand), brand)
    const { groups, unmatched } = groupRowsByBrandStore(rows, stores)
    const checkedAt = new Date().toISOString()
    const admin = getSupabaseAdmin()

    let updated = 0
    let skippedNoSku = 0
    const skippedNoCommitted = 0
    let skippedNotOnShopify = 0
    const skippedNotActiveOnShopify = 0
    const localUpdates: Array<{ id: string; shopify_available_quantity: number; shopify_checked_at: string }> = []
    const storeNames: string[] = []

    for (const group of groups) {
      storeNames.push(group.store.shop_name || group.store.domain)
      await runWithShopifyStoreDomain(group.store.domain, async () => {
        const inventoryIndex = await fetchShopifySkuInventoryIndex()
        const inventoryUpdates: ShopifyInventoryQuantityUpdate[] = []

        for (const row of group.rows) {
          const skuKey = normalizeShopifySku(row.sku)
          if (!skuKey) {
            skippedNoSku++
            continue
          }

          const inventoryTarget = inventoryIndex.get(skuKey)
          if (!inventoryTarget) {
            skippedNotOnShopify++
            continue
          }

          const committed =
            row.shopify_committed_quantity === null || row.shopify_committed_quantity === undefined
              ? 0
              : Number(row.shopify_committed_quantity)
          const netQty =
            calculatePosStockNetQty(row.quantity, Number.isFinite(committed) ? committed : 0) ??
            Math.trunc(Number(row.quantity) || 0)

          const availableQuantity = Math.max(0, Math.trunc(netQty))
          inventoryUpdates.push(...buildAvailableQuantityUpdates(inventoryTarget, availableQuantity))
          localUpdates.push({
            id: row.id,
            shopify_available_quantity: availableQuantity,
            shopify_checked_at: checkedAt,
          })
          updated++
        }

        const uniqueInventoryUpdates = [
          ...new Map(
            inventoryUpdates.map((entry) => [`${entry.inventoryItemId}::${entry.locationId}`, entry] as const)
          ).values(),
        ]

        await setShopifyAvailableQuantities(uniqueInventoryUpdates)
      })
    }

    const chunkSize = 100
    for (let i = 0; i < localUpdates.length; i += chunkSize) {
      const chunk = localUpdates.slice(i, i + chunkSize)
      await Promise.all(
        chunk.map((entry) =>
          admin
            .from('pos_stock')
            .update({
              shopify_available_quantity: entry.shopify_available_quantity,
              shopify_checked_at: entry.shopify_checked_at,
            })
            .eq('id', entry.id)
        )
      )
    }

    return NextResponse.json(
      {
        updated,
        skippedNoSku,
        skippedNoCommitted,
        skippedNotOnShopify,
        skippedNotActiveOnShopify,
        skippedUnmatchedBrand: unmatched.length,
        updates: localUpdates,
        storeName: storeNames.join(', '),
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to push Net Qty to Shopify.'
    return NextResponse.json({ error: message }, { status: shopifyStoreErrorStatus(message), headers: NO_STORE_HEADERS })
  }
}
