import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { normalizeShopifySku } from '@/lib/shopify'
import {
  buildShopifyVariantDetailsInput,
  fetchShopifySkuVariantIndex,
  updateShopifyVariantDetailsByProduct,
  type ShopifyVariantDetailsInput,
  type ShopifyVariantPushFields,
} from '@/lib/shopifyVariantDetailsPush'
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

type PosStockVariantDetailsRow = {
  id: string
  sku: string | null
  brand: string | null
  barcode: string
  base_price: number | null
  sale_price: number | null
  shopify_status: string | null
}

function parsePushFields(value: unknown): ShopifyVariantPushFields {
  if (value === 'barcode' || value === 'prices' || value === 'all') return value
  return 'all'
}

async function fetchPosStockRowsForVariantPush(ids?: string[], brand?: string): Promise<PosStockVariantDetailsRow[]> {
  const admin = getSupabaseAdmin()

  if (ids && ids.length > 0) {
    const all: PosStockVariantDetailsRow[] = []
    const chunkSize = 500
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize)
      const { data, error } = await admin
        .from('pos_stock')
        .select('id, sku, brand, barcode, base_price, sale_price, shopify_status')
        .in('id', chunk)
      if (error) throw new Error(error.message)
      all.push(...((data ?? []) as PosStockVariantDetailsRow[]))
    }
    return all
  }

  const all: PosStockVariantDetailsRow[] = []
  let from = 0

  while (true) {
    let query = admin
      .from('pos_stock')
      .select('id, sku, brand, barcode, base_price, sale_price, shopify_status')
      .order('id', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)
    if (brand) query = query.ilike('brand', brand.replace(/[%_\\]/g, '\\$&'))
    const { data, error } = await query

    if (error) throw new Error(error.message)

    const batch = (data ?? []) as PosStockVariantDetailsRow[]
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
  let fields: ShopifyVariantPushFields = 'all'
  let brand = ''
  try {
    const body = (await request.json().catch(() => ({}))) as { ids?: string[]; fields?: unknown; brand?: string }
    if (Array.isArray(body.ids) && body.ids.length > 0) {
      ids = body.ids.filter((id) => typeof id === 'string' && id.trim())
    }
    fields = parsePushFields(body.fields)
    brand = typeof body.brand === 'string' ? body.brand.trim() : ''
  } catch {
    ids = undefined
    fields = 'all'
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
    const rows = filterRowsByPosBrand(await fetchPosStockRowsForVariantPush(ids, brand), brand)
    const { groups, unmatched } = groupRowsByBrandStore(rows, stores)

    let updated = 0
    let skippedNoSku = 0
    let skippedNoData = 0
    let skippedNotOnShopify = 0
    const skippedNotActiveOnShopify = 0
    const updatedIds: string[] = []
    const storeNames: string[] = []

    for (const group of groups) {
      storeNames.push(group.store.shop_name || group.store.domain)
      await runWithShopifyStoreDomain(group.store.domain, async () => {
        const variantIndex = await fetchShopifySkuVariantIndex()
        const updatesByProduct = new Map<string, ShopifyVariantDetailsInput[]>()

        for (const row of group.rows) {
          const skuKey = normalizeShopifySku(row.sku)
          if (!skuKey) {
            skippedNoSku++
            continue
          }

          const target = variantIndex.get(skuKey)
          if (!target) {
            skippedNotOnShopify++
            continue
          }

          const variantInput = buildShopifyVariantDetailsInput(
            target,
            {
              barcode: row.barcode,
              base_price: row.base_price,
              sale_price: row.sale_price,
            },
            fields
          )

          if (!variantInput) {
            skippedNoData++
            continue
          }

          const existing = updatesByProduct.get(target.productId) ?? []
          existing.push(variantInput)
          updatesByProduct.set(target.productId, existing)
          updatedIds.push(row.id)
          updated++
        }

        await updateShopifyVariantDetailsByProduct(updatesByProduct)
      })
    }

    return NextResponse.json(
      {
        updated,
        skippedNoSku,
        skippedNoData,
        skippedNotOnShopify,
        skippedNotActiveOnShopify,
        skippedUnmatchedBrand: unmatched.length,
        fields,
        ids: updatedIds,
        storeName: storeNames.join(', '),
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to push variant details to Shopify.'
    return NextResponse.json({ error: message }, { status: shopifyStoreErrorStatus(message), headers: NO_STORE_HEADERS })
  }
}
