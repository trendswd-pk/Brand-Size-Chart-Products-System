import { NextRequest, NextResponse } from 'next/server'
import { getCookieName } from '@/lib/auth'
import { verifySession } from '@/lib/auth'
import { getSupabaseAdmin } from '@/lib/supabase-server'
import { PAGE_KEYS } from '@/lib/permissions'

export type PermissionEntry = {
  page_key: string
  can_view: boolean
  can_edit: boolean
  can_delete: boolean
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(getCookieName())?.value
  if (!token) {
    return NextResponse.json({ user: null, permissions: null })
  }
  const session = await verifySession(token)
  if (!session) {
    return NextResponse.json({ user: null, permissions: null })
  }

  const user = {
    id: session.userId,
    email: session.email,
    name: session.name,
    role: session.role,
  }

  const isViewer = session.role === 'viewer'
  const isAdmin = session.role === 'admin'

  if (isAdmin) {
    const permissions: PermissionEntry[] = PAGE_KEYS.map(({ key }) => ({
      page_key: key,
      can_view: true,
      can_edit: true,
      can_delete: true,
    }))
    return NextResponse.json({ user, permissions })
  }

  const { data: rows } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('page_key, can_view, can_edit, can_delete')
    .eq('user_id', session.userId)

  const byKey = new Map<string, PermissionEntry>()
  for (const row of rows ?? []) {
    byKey.set(row.page_key, {
      page_key: row.page_key,
      can_view: !!row.can_view,
      can_edit: isViewer ? false : !!row.can_edit,
      can_delete: isViewer ? false : !!row.can_delete,
    })
  }

  const permissions: PermissionEntry[] = PAGE_KEYS.map(({ key }) => {
    const p = byKey.get(key)
    return {
      page_key: key,
      can_view: p?.can_view ?? false,
      can_edit: isViewer ? false : (p?.can_edit ?? false),
      can_delete: isViewer ? false : (p?.can_delete ?? false),
    }
  })

  return NextResponse.json({ user, permissions })
}
