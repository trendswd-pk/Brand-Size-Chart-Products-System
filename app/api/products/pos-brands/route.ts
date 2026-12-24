import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { fetchPosBrandsByNamesServer } from '@/lib/posStockBrandsByName'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 60

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const PRODUCTS_DETAILS_PAGE_KEY = 'products-details'
const MAX_NAMES = 2000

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

  const body = (await request.json().catch(() => ({}))) as { names?: unknown }
  if (!Array.isArray(body.names)) return badRequest('Product Item Codes are required.')
  if (body.names.length > MAX_NAMES) return badRequest('Too many Item Codes.')

  const names = body.names.map((name) => String(name ?? '').trim()).filter(Boolean)

  try {
    const brands = await fetchPosBrandsByNamesServer(names)
    return NextResponse.json({ brands }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load product Brands.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
