import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifySession } from '@/lib/auth'
import { getCookieName } from '@/lib/auth'
import { getSupabaseAdmin } from '@/lib/supabase-server'
import bcrypt from 'bcryptjs'

async function getSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(getCookieName())?.value
  if (!token) return null
  return verifySession(token)
}

/** GET: Single user + permissions. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const { data: user, error } = await getSupabaseAdmin()
    .from('app_users')
    .select('id, name, email, role, created_at, updated_at')
    .eq('id', id)
    .single()

  if (error || !user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const { data: perms } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('page_key, can_view, can_edit, can_delete')
    .eq('user_id', id)

  return NextResponse.json({ user, permissions: perms ?? [] })
}

/** PATCH: Update user (name, role, optional password) and permissions. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Only Admin can edit users' }, { status: 403 })
  }

  const { id } = await params
  const body = await request.json()
  const { name, role, password, permissions } = body

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (name !== undefined) updates.name = String(name).trim()
  if (role !== undefined) {
    const r = (role as string).toLowerCase()
    if (!['admin', 'editor', 'viewer'].includes(r)) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
    }
    updates.role = r
  }
  if (password !== undefined && String(password).length > 0) {
    updates.password_hash = await bcrypt.hash(String(password), 10)
  }

  if (Object.keys(updates).length > 1) {
    const { error } = await getSupabaseAdmin().from('app_users').update(updates).eq('id', id)
    if (error) {
      console.error('Update user error:', error)
      return NextResponse.json({ error: 'Failed to update user' }, { status: 500 })
    }
  }

  if (Array.isArray(permissions)) {
    const roleLower = (role as string)?.toLowerCase()
    const isViewer = roleLower === 'viewer'
    await getSupabaseAdmin().from('user_permissions').delete().eq('user_id', id)
    for (const p of permissions) {
      if (!p?.page_key) continue
      await getSupabaseAdmin().from('user_permissions').insert({
        user_id: id,
        page_key: p.page_key,
        can_view: !!p.can_view,
        can_edit: isViewer ? false : !!p.can_edit,
        can_delete: isViewer ? false : !!p.can_delete,
      })
    }
  }

  const { data: user } = await getSupabaseAdmin()
    .from('app_users')
    .select('id, name, email, role, created_at, updated_at')
    .eq('id', id)
    .single()
  const { data: perms } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('page_key, can_view, can_edit, can_delete')
    .eq('user_id', id)

  return NextResponse.json({ user, permissions: perms ?? [] })
}

/** DELETE: Remove user. Admin only. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Only Admin can delete users' }, { status: 403 })
  }

  const { id } = await params
  if (id === session.userId) {
    return NextResponse.json({ error: 'Cannot delete your own account' }, { status: 400 })
  }

  const { error } = await getSupabaseAdmin().from('app_users').delete().eq('id', id)
  if (error) {
    console.error('Delete user error:', error)
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
