import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import {
  buildMappedLaamExport,
  colorGroupsFromRows,
  laamFormLists,
  parseLaamExportIds,
  parseLaamExportOptions,
  productFieldsFromRow,
  variantFieldsFromRows,
} from '@/lib/laam/exportBuild'
import { resolveLaamReviewImages } from '@/lib/laam/reviewImages'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const runtime = 'nodejs'
export const maxDuration = 60

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const PRODUCTS_DETAILS_PAGE_KEY = 'products-details'

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
}

function forbidden() {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: NO_STORE_HEADERS })
}

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE_HEADERS })
}

async function getSession(request: NextRequest) {
  const token = request.cookies.get(getCookieName())?.value
  if (!token) return null
  return verifySession(token)
}

async function canViewProductsDetails(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_view, can_edit')
    .eq('user_id', userId)
    .eq('page_key', PRODUCTS_DETAILS_PAGE_KEY)
    .maybeSingle()
  return Boolean(data?.can_view || data?.can_edit)
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canViewProductsDetails(session.userId, session.role))) return forbidden()

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const ids = parseLaamExportIds(body)
  if (typeof ids === 'string') return badRequest(ids)
  if (ids.length !== 1) return badRequest('Open the Laam form for one product at a time.')

  const options = parseLaamExportOptions(body, false)
  if (typeof options === 'string') return badRequest(options)
  const colorFilter = String(body.color ?? '').trim()

  try {
    const mapped = await buildMappedLaamExport(ids, options, colorFilter)
    if (mapped.rows.length === 0) {
      if (colorFilter) return badRequest(`No variants found for color ${colorFilter}.`)
      return badRequest(
        `No products matched ${options.category} and ${options.brand === 'shaposh' ? 'SHAPOSH' : 'SUBRANG'}.`
      )
    }
    const lists = laamFormLists(options.category, options.brand)
    const fields = productFieldsFromRow(mapped.rows[0], lists.hasLining)
    const { data: productRow } = await getSupabaseAdmin()
      .from('product_details')
      .select('title, item_code')
      .eq('id', ids[0])
      .maybeSingle()
    const originalTitle = String(productRow?.title ?? '').trim()
    if (!colorFilter && originalTitle) fields['Product Title'] = originalTitle
    const images = await resolveLaamReviewImages({
      brand: options.brand,
      title: originalTitle || fields['Product Title'] || '',
      itemCode: String(productRow?.item_code ?? '').trim(),
    })
    if (!fields.Images.trim()) fields.Images = images.value
    return NextResponse.json(
      {
        fields,
        variants: variantFieldsFromRows(mapped.rows),
        colors: colorGroupsFromRows(mapped.rows),
        lists,
        images,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load the Laam form.'
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS })
  }
}
