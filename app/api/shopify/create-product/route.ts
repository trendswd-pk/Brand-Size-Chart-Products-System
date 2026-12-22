import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import type { ProductDetail } from '@/lib/productDetails'
import {
  PRODUCT_STATUS,
  formatCollectionHandles,
  normalizeProductStatus,
  normalizeSizeChartRequired,
} from '@/lib/productDetails'
import { normalizeDescriptionData } from '@/lib/productDescriptionHtml'
import { normalizeProductVariantsData } from '@/lib/productVariants'
import {
  normalizeMeasurementProfile,
  type GarmentTypeRow,
} from '@/lib/sizeVariants'
import { createShopifyProductFromDetail } from '@/lib/shopifyProductPush'
import { runWithShopifyStoreDomain } from '@/lib/shopifyStoreContext'
import { getShopifyStoreByIdServer } from '@/lib/shopifyStoresServer'
import { SIZE_CHART_STATUS } from '@/lib/sizeCharts'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const PRODUCTS_DETAILS_PAGE_KEY = 'products-details'

const PRODUCT_DETAIL_SELECT =
  'id, title, item_code, stuff, product_type, category, status, discount_percent, sale_price, retail_price, variant_grams, size_chart_id, collection_handles, body_html, description_data, variants_data, created_at, updated_at'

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

async function canEditProductsDetails(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  if (role === 'viewer') return false
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_edit')
    .eq('user_id', userId)
    .eq('page_key', PRODUCTS_DETAILS_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_edit
}

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
}

function rowToProductDetail(
  row: Record<string, unknown>,
  garmentTypeRows: GarmentTypeRow[]
): ProductDetail {
  const discount = row.discount_percent
  const sale = row.sale_price
  const retail = row.retail_price
  const grams = row.variant_grams
  const sizeChartId = parseOptionalText(row.size_chart_id)
  return {
    id: String(row.id ?? ''),
    title: parseOptionalText(row.title),
    item_code: parseOptionalText(row.item_code),
    stuff: parseOptionalText(row.stuff),
    product_type: parseOptionalText(row.product_type),
    category: parseOptionalText(row.category),
    status: normalizeProductStatus(row.status ?? PRODUCT_STATUS.pending),
    discount_percent: discount === null || discount === undefined || discount === '' ? null : Number(discount),
    sale_price: sale === null || sale === undefined || sale === '' ? null : Number(sale),
    retail_price: retail === null || retail === undefined || retail === '' ? null : Number(retail),
    variant_grams: grams === null || grams === undefined || grams === '' ? null : Number(grams),
    size_chart_id: sizeChartId || null,
    size_chart_required: normalizeSizeChartRequired(row.size_chart_required, sizeChartId || null),
    collection_handles: formatCollectionHandles(row.collection_handles),
    body_html: String(row.body_html ?? ''),
    description_data: normalizeDescriptionData(row.description_data, garmentTypeRows),
    variants_data: normalizeProductVariantsData(row.variants_data),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEditProductsDetails(session.userId, session.role))) return forbidden()

  let productId = ''
  let storeId = ''
  let sizeChartImageBase64 = ''
  let sizeChartImageFilename = ''
  try {
    const body = (await request.json().catch(() => ({}))) as {
      id?: string
      storeId?: string
      sizeChartImageBase64?: string
      sizeChartImageFilename?: string
    }
    productId = typeof body.id === 'string' ? body.id.trim() : ''
    storeId = typeof body.storeId === 'string' ? body.storeId.trim() : ''
    sizeChartImageBase64 =
      typeof body.sizeChartImageBase64 === 'string' ? body.sizeChartImageBase64.trim() : ''
    sizeChartImageFilename =
      typeof body.sizeChartImageFilename === 'string' ? body.sizeChartImageFilename.trim() : ''
  } catch {
    productId = ''
  }

  if (!productId) {
    return NextResponse.json({ error: 'Product id is required.' }, { status: 400, headers: NO_STORE_HEADERS })
  }
  if (!storeId) {
    return NextResponse.json({ error: 'Select a connected Shopify store.' }, { status: 400, headers: NO_STORE_HEADERS })
  }

  try {
    const { data, error } = await getSupabaseAdmin()
      .from('product_details')
      .select(PRODUCT_DETAIL_SELECT)
      .eq('id', productId)
      .maybeSingle()

    if (error) throw new Error(error.message)
    if (!data) {
      return NextResponse.json({ error: 'Product not found.' }, { status: 404, headers: NO_STORE_HEADERS })
    }

    const { data: garmentRows } = await getSupabaseAdmin()
      .from('garment_types')
      .select('id, label, slug, measurement_profile, sort_order, created_at')
      .order('sort_order', { ascending: true })
    const garmentTypeRows: GarmentTypeRow[] = (garmentRows ?? []).map((item) => {
      const rec = item as Record<string, unknown>
      const label = String(rec.label ?? '').trim()
      return {
        id: String(rec.id ?? ''),
        label,
        slug: String(rec.slug ?? '').trim(),
        measurement_profile: normalizeMeasurementProfile(rec.measurement_profile),
        sort_order: Number(rec.sort_order) || 0,
        created_at: String(rec.created_at ?? ''),
      }
    })
    const product = rowToProductDetail(data as Record<string, unknown>, garmentTypeRows)
    const store = await getShopifyStoreByIdServer(storeId)
    const result = await runWithShopifyStoreDomain(store.domain, () =>
      createShopifyProductFromDetail(product, {
        sizeChartImage: sizeChartImageBase64
          ? {
              base64: sizeChartImageBase64,
              filename: sizeChartImageFilename || undefined,
              alt: `${product.title} size chart`,
            }
          : null,
      })
    )

    // Product is live on Shopify — mark it Updated so Create on Shopify is hidden.
    const { error: productStatusError } = await getSupabaseAdmin()
      .from('product_details')
      .update({ status: PRODUCT_STATUS.updated })
      .eq('id', productId)
    if (productStatusError) {
      throw new Error(
        `Shopify product created, but failed to set product status to Updated: ${productStatusError.message}`
      )
    }

    // Linked size chart is in use on Shopify — mark it Updated too.
    if (product.size_chart_id) {
      const { error: chartStatusError } = await getSupabaseAdmin()
        .from('size_charts')
        .update({ status: SIZE_CHART_STATUS.updated })
        .eq('id', product.size_chart_id)
      if (chartStatusError) {
        throw new Error(
          `Shopify product created, but failed to set linked size chart status to Updated: ${chartStatusError.message}`
        )
      }
    }

    return NextResponse.json(
      {
        ...result,
        storeName: store.shop_name || store.domain,
        storeDomain: store.domain,
        productStatus: PRODUCT_STATUS.updated,
        sizeChartStatus: product.size_chart_id ? SIZE_CHART_STATUS.updated : null,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create product on Shopify.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
