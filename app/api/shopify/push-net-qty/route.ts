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
  quantity: number
  shopify_committed_quantity: number | null
  shopify_status: string | null
}

async function fetchPosStockRowsForPush(ids?: string[]): Promise<PosStockPushRow[]> {
  const admin = getSupabaseAdmin()

  if (ids && ids.length > 0) {
    const all: PosStockPushRow[] = []
    const chunkSize = 500
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize)
      const { data, error } = await admin
        .from('pos_stock')
        .select('id, sku, quantity, shopify_committed_quantity, shopify_status')
        .in('id', chunk)
      if (error) throw new Error(error.message)
      all.push(...((data ?? []) as PosStockPushRow[]))
    }
    return all
  }

  const all: PosStockPushRow[] = []
  let from = 0

  while (true) {
    const { data, error } = await admin
      .from('pos_stock')
      .select('id, sku, quantity, shopify_committed_quantity, shopify_status')
      .order('id', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)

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
  try {
    const body = (await request.json().catch(() => ({}))) as { ids?: string[] }
    if (Array.isArray(body.ids) && body.ids.length > 0) {
      ids = body.ids.filter((id) => typeof id === 'string' && id.trim())
    }
  } catch {
    ids = undefined
  }

  try {
    const [rows, inventoryIndex] = await Promise.all([fetchPosStockRowsForPush(ids), fetchShopifySkuInventoryIndex()])
    const checkedAt = new Date().toISOString()
    const admin = getSupabaseAdmin()

    let updated = 0
    let skippedNoSku = 0
    let skippedNoCommitted = 0
    let skippedNotOnShopify = 0
    let skippedNotActiveOnShopify = 0

    const inventoryUpdates: ShopifyInventoryQuantityUpdate[] = []
    const localUpdates: Array<{ id: string; shopify_available_quantity: number; shopify_checked_at: string }> = []

    for (const row of rows) {
      const skuKey = normalizeShopifySku(row.sku)
      if (!skuKey) {
        skippedNoSku++
        continue
      }

      if (row.shopify_committed_quantity === null || row.shopify_committed_quantity === undefined) {
        skippedNoCommitted++
        continue
      }

      if (row.shopify_status !== 'on_shopify') {
        if (!row.shopify_status || row.shopify_status === 'not_on_shopify' || row.shopify_status === 'no_sku') {
          skippedNotOnShopify++
        } else {
          skippedNotActiveOnShopify++
        }
        continue
      }

      const inventoryTarget = inventoryIndex.get(skuKey)
      if (!inventoryTarget) {
        skippedNotOnShopify++
        continue
      }

      const netQty = calculatePosStockNetQty(row.quantity, row.shopify_committed_quantity)

      if (netQty === null) {
        skippedNoCommitted++
        continue
      }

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
        updates: localUpdates,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to push Net Qty to Shopify.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
