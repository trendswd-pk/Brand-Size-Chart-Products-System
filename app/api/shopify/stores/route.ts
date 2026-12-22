import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { getSupabaseAdmin } from '@/lib/supabase-server'
import { fetchDistinctPosStockBrandsServer } from '@/lib/posStockBrandStores'
import { matchedBrandsForStore } from '@/lib/shopifyBrandMatch'
import {
  connectShopifyStoreServer,
  disconnectShopifyStoreServer,
  listShopifyStoresServer,
  reverifyShopifyStoreServer,
  setDefaultShopifyStoreServer,
} from '@/lib/shopifyStoresServer'

export const maxDuration = 60

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const PAGE_KEY = 'settings-shopify-stores'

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
  const admin = getSupabaseAdmin()
  const { data } = await admin
    .from('user_permissions')
    .select('can_view')
    .eq('user_id', userId)
    .eq('page_key', PAGE_KEY)
    .maybeSingle()
  if (data?.can_view) return true

  const { data: pageRows } = await admin
    .from('user_permissions')
    .select('can_view, can_edit, page_key')
    .eq('user_id', userId)
    .in('page_key', [
      'products-details',
      'women-size-chart',
      'kids-size-chart',
      'pos-stock',
      'str-stock',
    ])
  return (pageRows ?? []).some((row) => Boolean(row.can_view || row.can_edit))
}

async function canEdit(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  if (role === 'viewer') return false
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_edit')
    .eq('user_id', userId)
    .eq('page_key', PAGE_KEY)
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
    .eq('page_key', PAGE_KEY)
    .maybeSingle()
  return !!data?.can_delete
}

export async function GET(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canView(session.userId, session.role))) return forbidden()

  try {
    const stores = await listShopifyStoresServer()
    const includePosBrands = new URL(request.url).searchParams.get('posBrands') === '1'
    if (!includePosBrands) {
      return NextResponse.json({ stores }, { headers: NO_STORE_HEADERS })
    }

    let brands: string[] = []
    try {
      brands = await fetchDistinctPosStockBrandsServer()
    } catch {
      brands = []
    }
    return NextResponse.json(
      {
        brands,
        stores: stores.map((store) => ({
          ...store,
          matchedBrands: matchedBrandsForStore(store, brands, stores),
        })),
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load Shopify stores.'
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEdit(session.userId, session.role))) return forbidden()

  try {
    const body = (await request.json().catch(() => ({}))) as { domain?: string }
    const store = await connectShopifyStoreServer(String(body.domain ?? ''))
    return NextResponse.json({ store }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not connect Shopify store.'
    const status = message.includes('already connected') || message.includes('Enter a Shopify') ? 400 : 400
    return NextResponse.json({ error: message }, { status, headers: NO_STORE_HEADERS })
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEdit(session.userId, session.role))) return forbidden()

  try {
    const body = (await request.json().catch(() => ({}))) as {
      id?: string
      isDefault?: boolean
      reverify?: boolean
    }
    const id = String(body.id ?? '').trim()
    if (!id) {
      return NextResponse.json({ error: 'Store id is required.' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    if (body.reverify) {
      const store = await reverifyShopifyStoreServer(id)
      return NextResponse.json({ store }, { headers: NO_STORE_HEADERS })
    }
    if (body.isDefault) {
      const store = await setDefaultShopifyStoreServer(id)
      return NextResponse.json({ store }, { headers: NO_STORE_HEADERS })
    }
    return NextResponse.json({ error: 'Nothing to update.' }, { status: 400, headers: NO_STORE_HEADERS })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not update Shopify store.'
    return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE_HEADERS })
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canDelete(session.userId, session.role))) return forbidden()

  try {
    const { searchParams } = new URL(request.url)
    const id = String(searchParams.get('id') ?? '').trim()
    if (!id) {
      return NextResponse.json({ error: 'Store id is required.' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    await disconnectShopifyStoreServer(id)
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not disconnect Shopify store.'
    return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE_HEADERS })
  }
}
