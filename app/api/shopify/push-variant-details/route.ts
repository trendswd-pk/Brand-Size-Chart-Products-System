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
  barcode: string
  base_price: number | null
  sale_price: number | null
  shopify_status: string | null
}

function parsePushFields(value: unknown): ShopifyVariantPushFields {
  if (value === 'barcode' || value === 'prices' || value === 'all') return value
  return 'all'
}

async function fetchPosStockRowsForVariantPush(ids?: string[]): Promise<PosStockVariantDetailsRow[]> {
  const admin = getSupabaseAdmin()

  if (ids && ids.length > 0) {
    const all: PosStockVariantDetailsRow[] = []
    const chunkSize = 500
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize)
      const { data, error } = await admin
        .from('pos_stock')
        .select('id, sku, barcode, base_price, sale_price, shopify_status')
        .in('id', chunk)
      if (error) throw new Error(error.message)
      all.push(...((data ?? []) as PosStockVariantDetailsRow[]))
    }
    return all
  }

  const all: PosStockVariantDetailsRow[] = []
  let from = 0

  while (true) {
    const { data, error } = await admin
      .from('pos_stock')
      .select('id, sku, barcode, base_price, sale_price, shopify_status')
      .order('id', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)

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
  try {
    const body = (await request.json().catch(() => ({}))) as { ids?: string[]; fields?: unknown }
    if (Array.isArray(body.ids) && body.ids.length > 0) {
      ids = body.ids.filter((id) => typeof id === 'string' && id.trim())
    }
    fields = parsePushFields(body.fields)
  } catch {
    ids = undefined
    fields = 'all'
  }

  try {
    const [rows, variantIndex] = await Promise.all([fetchPosStockRowsForVariantPush(ids), fetchShopifySkuVariantIndex()])

    let updated = 0
    let skippedNoSku = 0
    let skippedNoData = 0
    let skippedNotOnShopify = 0
    const skippedNotActiveOnShopify = 0

    const updatesByProduct = new Map<string, ShopifyVariantDetailsInput[]>()
    const updatedIds: string[] = []

    for (const row of rows) {
      const skuKey = normalizeShopifySku(row.sku)
      if (!skuKey) {
        skippedNoSku++
        continue
      }

      // Look up SKU live on Shopify (Active / Draft / Archived). Local status is not a gate.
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

    return NextResponse.json(
      {
        updated,
        skippedNoSku,
        skippedNoData,
        skippedNotOnShopify,
        skippedNotActiveOnShopify,
        fields,
        ids: updatedIds,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to push variant details to Shopify.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
