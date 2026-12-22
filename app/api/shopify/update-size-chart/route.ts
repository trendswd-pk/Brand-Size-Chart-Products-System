import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { SIZE_CHART_CATEGORY, SIZE_CHART_STATUS, type SizeChartCategory } from '@/lib/sizeCharts'
import { attachSizeChartImageMetafieldToProducts } from '@/lib/shopifySizeChartMetafield'
import { resolveStoreForPosBrand } from '@/lib/shopifyBrandMatch'
import { shopifyStoreErrorStatus, withConnectedShopifyStore } from '@/lib/shopifyStoreAction'
import { listShopifyStoresServer } from '@/lib/shopifyStoresServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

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

function pageKeyForCategory(category: SizeChartCategory): string {
  return category === SIZE_CHART_CATEGORY.kids ? 'kids-size-chart' : 'women-size-chart'
}

async function canEditSizeChartCategory(
  userId: string,
  role: string,
  category: SizeChartCategory
): Promise<boolean> {
  if (role === 'admin') return true
  if (role === 'viewer') return false
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_edit')
    .eq('user_id', userId)
    .eq('page_key', pageKeyForCategory(category))
    .maybeSingle()
  return !!data?.can_edit
}

function parseCategory(value: unknown): SizeChartCategory | null {
  const raw = String(value ?? '').trim().toLowerCase()
  if (raw === SIZE_CHART_CATEGORY.kids) return SIZE_CHART_CATEGORY.kids
  if (raw === SIZE_CHART_CATEGORY.women) return SIZE_CHART_CATEGORY.women
  return null
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()

  let sizeChartId = ''
  let category: SizeChartCategory | null = null
  let productIds: string[] = []
  let sizeChartImageBase64 = ''
  let sizeChartImageFilename = ''

  try {
    const body = (await request.json().catch(() => ({}))) as {
      sizeChartId?: string
      category?: string
      productIds?: unknown
      sizeChartImageBase64?: string
      sizeChartImageFilename?: string
    }
    sizeChartId = typeof body.sizeChartId === 'string' ? body.sizeChartId.trim() : ''
    category = parseCategory(body.category)
    sizeChartImageBase64 =
      typeof body.sizeChartImageBase64 === 'string' ? body.sizeChartImageBase64.trim() : ''
    sizeChartImageFilename =
      typeof body.sizeChartImageFilename === 'string' ? body.sizeChartImageFilename.trim() : ''
    productIds = Array.isArray(body.productIds)
      ? body.productIds.map((id) => String(id ?? '').trim()).filter(Boolean)
      : []
  } catch {
    sizeChartId = ''
  }

  if (!category) {
    return NextResponse.json({ error: 'Size chart category is required.' }, { status: 400, headers: NO_STORE_HEADERS })
  }
  if (!(await canEditSizeChartCategory(session.userId, session.role, category))) {
    return forbidden()
  }
  if (!sizeChartId) {
    return NextResponse.json({ error: 'Size chart id is required.' }, { status: 400, headers: NO_STORE_HEADERS })
  }
  if (!sizeChartImageBase64) {
    return NextResponse.json(
      { error: 'Size chart image is required.' },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  if (!productIds.length) {
    return NextResponse.json(
      { error: 'Select at least one Shopify product.' },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  try {
    const { data: chartRow, error: chartError } = await getSupabaseAdmin()
      .from('size_charts')
      .select('id, category, article_code, brand')
      .eq('id', sizeChartId)
      .eq('category', category)
      .maybeSingle()

    if (chartError) throw new Error(chartError.message)
    if (!chartRow) {
      return NextResponse.json({ error: 'Size chart not found.' }, { status: 404, headers: NO_STORE_HEADERS })
    }

    const articleCode = String((chartRow as { article_code?: string }).article_code ?? '').trim()
    const brand = String((chartRow as { brand?: string }).brand ?? '').trim()
    if (!brand) {
      return NextResponse.json(
        { error: 'Select a Brand on this size chart before updating Shopify.' },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const stores = await listShopifyStoresServer()
    const matchedStore = resolveStoreForPosBrand(brand, stores)
    if (!matchedStore) {
      return NextResponse.json(
        { error: `Brand "${brand}" does not uniquely match a connected Shopify store.` },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    const { store, result } = await withConnectedShopifyStore(matchedStore.id, () =>
      attachSizeChartImageMetafieldToProducts({
        productIds,
        image: {
          base64: sizeChartImageBase64,
          filename: sizeChartImageFilename || undefined,
          alt: articleCode ? `${articleCode} size chart` : 'Product size chart',
        },
      })
    )

    const { error: statusError } = await getSupabaseAdmin()
      .from('size_charts')
      .update({ status: SIZE_CHART_STATUS.updated })
      .eq('id', sizeChartId)
      .eq('category', category)

    if (statusError) {
      throw new Error(
        `Size chart updated on Shopify, but failed to set chart status to Updated: ${statusError.message}`
      )
    }

    return NextResponse.json(
      {
        updatedCount: result.updatedProductIds.length,
        failedCount: result.failed.length,
        updatedProductIds: result.updatedProductIds,
        failed: result.failed,
        sizeChartStatus: SIZE_CHART_STATUS.updated,
        imageUrl: result.imageUrl,
        storeName: store.shop_name || store.domain,
        storeDomain: store.domain,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update size chart on Shopify.'
    return NextResponse.json({ error: message }, { status: shopifyStoreErrorStatus(message), headers: NO_STORE_HEADERS })
  }
}
