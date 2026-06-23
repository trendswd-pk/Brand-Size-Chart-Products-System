import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import type { ProductDetail } from '@/lib/productDetails'
import { PRODUCT_STATUS, normalizeProductStatus } from '@/lib/productDetails'
import { normalizeDescriptionData } from '@/lib/productDescriptionHtml'
import { normalizeProductVariantsData } from '@/lib/productVariants'
import { createShopifyProductFromDetail } from '@/lib/shopifyProductPush'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const PRODUCTS_DETAILS_PAGE_KEY = 'products-details'

const PRODUCT_DETAIL_SELECT =
  'id, title, item_code, stuff, product_type, category, status, discount_percent, sale_price, retail_price, variant_grams, body_html, description_data, variants_data, created_at, updated_at'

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

function rowToProductDetail(row: Record<string, unknown>): ProductDetail {
  const discount = row.discount_percent
  const sale = row.sale_price
  const retail = row.retail_price
  const grams = row.variant_grams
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
    body_html: String(row.body_html ?? ''),
    description_data: normalizeDescriptionData(row.description_data, []),
    variants_data: normalizeProductVariantsData(row.variants_data),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEditProductsDetails(session.userId, session.role))) return forbidden()

  let productId: string | undefined
  try {
    const body = (await request.json().catch(() => ({}))) as { id?: string }
    productId = typeof body.id === 'string' ? body.id.trim() : ''
  } catch {
    productId = ''
  }

  if (!productId) {
    return NextResponse.json({ error: 'Product id is required.' }, { status: 400, headers: NO_STORE_HEADERS })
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

    const product = rowToProductDetail(data as Record<string, unknown>)
    const result = await createShopifyProductFromDetail(product)

    return NextResponse.json(result, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create product on Shopify.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
