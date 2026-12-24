import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import {
  createStrStockServer,
  deleteStrStockItemsServer,
  deleteStrStockServer,
  queryStrStockListServer,
  queryStrStockMatchingIdsServer,
  updateStrStockServer,
  type StrStockShopifyStatusFilter,
} from '@/lib/strStockServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const STR_STOCK_PAGE_KEY = 'str-stock'

const SHOPIFY_STATUS_VALUES = new Set<StrStockShopifyStatusFilter>([
  'all',
  'on_shopify',
  'not_on_shopify',
  'no_sku',
  'unchecked',
  'draft_on_shopify',
  'archived_on_shopify',
  'brand_mismatch',
])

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

async function canView(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_view')
    .eq('user_id', userId)
    .eq('page_key', STR_STOCK_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_view
}

async function canEdit(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  if (role === 'viewer') return false
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_edit')
    .eq('user_id', userId)
    .eq('page_key', STR_STOCK_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_edit
}

async function canDelete(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  if (role === 'viewer') return false
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_delete')
    .eq('user_id', userId)
    .eq('page_key', STR_STOCK_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_delete
}

export async function GET(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canView(session.userId, session.role))) return forbidden()

  try {
    const { searchParams } = new URL(request.url)
    const search = String(searchParams.get('q') ?? searchParams.get('search') ?? '')
    const shopifyRaw = String(searchParams.get('shopifyStatus') ?? 'all') as StrStockShopifyStatusFilter
    const shopifyStatus = SHOPIFY_STATUS_VALUES.has(shopifyRaw) ? shopifyRaw : 'all'
    const brand = String(searchParams.get('brand') ?? '').trim()

    if (searchParams.get('ids') === '1') {
      const ids = await queryStrStockMatchingIdsServer({ search, shopifyStatus, brand })
      return NextResponse.json({ ids, totalCount: ids.length }, { headers: NO_STORE_HEADERS })
    }

    const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1)
    const pageSize = Math.max(1, Number(searchParams.get('pageSize') ?? 50) || 50)
    const result = await queryStrStockListServer({ page, pageSize, search, shopifyStatus, brand })
    return NextResponse.json(result, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load STR stock.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEdit(session.userId, session.role))) return forbidden()

  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const item = await createStrStockServer(body)
    return NextResponse.json(item, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create STR stock item.' },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEdit(session.userId, session.role))) return forbidden()

  try {
    const { searchParams } = new URL(request.url)
    const id = String(searchParams.get('id') ?? '').trim()
    if (!id) {
      return NextResponse.json({ error: 'Missing id.' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const item = await updateStrStockServer(id, body)
    return NextResponse.json(item, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update STR stock item.' },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canDelete(session.userId, session.role))) return forbidden()

  try {
    const { searchParams } = new URL(request.url)
    const id = String(searchParams.get('id') ?? '').trim()
    if (id) {
      await deleteStrStockServer(id)
      return NextResponse.json({ ok: true, deleted: 1 }, { headers: NO_STORE_HEADERS })
    }

    const body = (await request.json().catch(() => ({}))) as { ids?: unknown }
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      : []
    if (ids.length === 0) {
      return NextResponse.json({ error: 'Missing id or ids.' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    const deleted = await deleteStrStockItemsServer(ids)
    return NextResponse.json({ ok: true, deleted }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete STR stock item.' },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
}
