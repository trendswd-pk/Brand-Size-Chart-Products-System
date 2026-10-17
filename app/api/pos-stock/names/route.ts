import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { searchUniquePosStockNamesServer } from '@/lib/posStockServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 30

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

  const q = String(request.nextUrl.searchParams.get('q') ?? '').trim()
  const limitRaw = Number(request.nextUrl.searchParams.get('limit') ?? '40')
  const limit = Number.isFinite(limitRaw) ? limitRaw : 40

  if (!q) {
    return NextResponse.json({ names: [] }, { headers: NO_STORE_HEADERS })
  }

  try {
    const names = await searchUniquePosStockNamesServer(q, limit)
    return NextResponse.json({ names }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to search POS Stock names.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
