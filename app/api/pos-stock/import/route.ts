import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import {
  bulkWritePosStockServer,
  fetchPosStockSkuIndexServer,
  type PosStockWritePayload,
} from '@/lib/posStockServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const POS_STOCK_PAGE_KEY = 'pos-stock'
const MAX_ROWS_PER_REQUEST = 3000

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

async function canEditPosStock(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  if (role === 'viewer') return false
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_edit')
    .eq('user_id', userId)
    .eq('page_key', POS_STOCK_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_edit
}

function isWritePayload(value: unknown): value is PosStockWritePayload {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.name === 'string' && row.name.trim().length > 0
}

export async function GET(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEditPosStock(session.userId, session.role))) return forbidden()

  try {
    const items = await fetchPosStockSkuIndexServer()
    return NextResponse.json({ items }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load POS stock SKU index.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEditPosStock(session.userId, session.role))) return forbidden()

  try {
    const body = (await request.json().catch(() => ({}))) as {
      inserts?: unknown[]
      updates?: unknown[]
    }

    const inserts = (Array.isArray(body.inserts) ? body.inserts : []).filter(isWritePayload)
    const updates = (Array.isArray(body.updates) ? body.updates : []).filter((row): row is { id: string } & PosStockWritePayload => {
      if (!row || typeof row !== 'object') return false
      const entry = row as Record<string, unknown>
      return typeof entry.id === 'string' && entry.id.trim().length > 0 && isWritePayload(row)
    })

    if (inserts.length + updates.length === 0) {
      return NextResponse.json({ inserted: 0, updated: 0 }, { headers: NO_STORE_HEADERS })
    }

    if (inserts.length + updates.length > MAX_ROWS_PER_REQUEST) {
      return NextResponse.json(
        { error: `Too many rows in one request (max ${MAX_ROWS_PER_REQUEST}).` },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    const result = await bulkWritePosStockServer({ inserts, updates })
    return NextResponse.json(result, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to import POS stock.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
