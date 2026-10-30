import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { fetchPosStockRowsByNameServer } from '@/lib/posStockServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 60

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const POS_STOCK_PAGE_KEY = 'pos-stock'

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

async function canViewPosStock(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_view')
    .eq('user_id', userId)
    .eq('page_key', POS_STOCK_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_view
}

export async function GET(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canViewPosStock(session.userId, session.role))) return forbidden()

  const name = String(request.nextUrl.searchParams.get('name') ?? '').trim()
  if (!name) {
    return NextResponse.json({ items: [] }, { headers: NO_STORE_HEADERS })
  }

  try {
    const items = await fetchPosStockRowsByNameServer(name)
    return NextResponse.json({ items, total: items.length }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load POS Stock by name.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
