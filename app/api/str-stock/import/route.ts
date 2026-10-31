import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { importStrStockRowsServer } from '@/lib/strStockServer'
import type { StrStockInput } from '@/lib/strStock'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const STR_STOCK_PAGE_KEY = 'str-stock'
const MAX_ROWS_PER_REQUEST = 5000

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

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEdit(session.userId, session.role))) return forbidden()

  try {
    const body = (await request.json().catch(() => ({}))) as { rows?: unknown[] }
    const rows = (Array.isArray(body.rows) ? body.rows : []) as StrStockInput[]
    if (rows.length === 0) {
      return NextResponse.json({ inserted: 0, updated: 0, skipped: 0, errors: [] }, { headers: NO_STORE_HEADERS })
    }
    if (rows.length > MAX_ROWS_PER_REQUEST) {
      return NextResponse.json(
        { error: `Too many rows in one request (max ${MAX_ROWS_PER_REQUEST}).` },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const result = await importStrStockRowsServer(rows)
    return NextResponse.json(result, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to import STR stock.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
