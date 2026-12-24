import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { resolveShopifyStoreForBrand } from '@/lib/productShopifyStore'
import { fetchShopifyProductsWithCollections } from '@/lib/shopifyProducts'
import { shopifyStoreErrorStatus, withConnectedShopifyStore } from '@/lib/shopifyStoreAction'
import { getSupabaseAdmin } from '@/lib/supabase-server'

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

async function getSession(request: NextRequest) {
  const token = request.cookies.get(getCookieName())?.value
  if (!token) return null
  return verifySession(token)
}

async function canAccessProductsDetails(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_view, can_edit')
    .eq('user_id', userId)
    .eq('page_key', PRODUCTS_DETAILS_PAGE_KEY)
    .maybeSingle()
  return Boolean(data?.can_view || data?.can_edit)
}

export async function GET(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canAccessProductsDetails(session.userId, session.role))) return forbidden()

  const q = request.nextUrl.searchParams.get('q')?.trim() ?? ''
  const brand = request.nextUrl.searchParams.get('brand')?.trim() ?? ''
  if (!brand) {
    return NextResponse.json({ error: 'Select a Brand first.' }, { status: 400, headers: NO_STORE_HEADERS })
  }
  if (!q) {
    return NextResponse.json({ products: [] }, { headers: NO_STORE_HEADERS })
  }

  try {
    const store = await resolveShopifyStoreForBrand(brand)
    const { result: products } = await withConnectedShopifyStore(store.id, () =>
      fetchShopifyProductsWithCollections(q)
    )
    return NextResponse.json({ products }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to search Shopify products.'
    const status = /access denied|ACCESS_DENIED/i.test(message) ? 403 : shopifyStoreErrorStatus(message)
    return NextResponse.json(
      {
        error: /access denied|ACCESS_DENIED/i.test(message)
          ? 'Shopify denied products access. Enable read_products on your Shopify app, then reinstall/reauthorize.'
          : message,
      },
      { status, headers: NO_STORE_HEADERS }
    )
  }
}
