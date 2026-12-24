import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { loadDashboardPayload, type DashboardAccess } from '@/lib/dashboardServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 60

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

async function canView(userId: string, role: string, pageKey: string): Promise<boolean> {
  if (role === 'admin') return true
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_view')
    .eq('user_id', userId)
    .eq('page_key', pageKey)
    .maybeSingle()
  return !!data?.can_view
}

async function canViewShopifyStores(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  if (await canView(userId, role, 'settings-shopify-stores')) return true
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_view, page_key')
    .eq('user_id', userId)
    .in('page_key', ['products-details', 'women-size-chart', 'kids-size-chart', 'pos-stock', 'str-stock'])
  return (data ?? []).some((row) => Boolean(row.can_view))
}

export async function GET(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canView(session.userId, session.role, 'dashboard'))) return forbidden()

  try {
    const access: DashboardAccess = {
      products: await canView(session.userId, session.role, 'products-details'),
      womenCharts: await canView(session.userId, session.role, 'women-size-chart'),
      kidsCharts: await canView(session.userId, session.role, 'kids-size-chart'),
      posStock: await canView(session.userId, session.role, 'pos-stock'),
      strStock: await canView(session.userId, session.role, 'str-stock'),
      shopifyStores: await canViewShopifyStores(session.userId, session.role),
    }
    const payload = await loadDashboardPayload(access)
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load dashboard.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
