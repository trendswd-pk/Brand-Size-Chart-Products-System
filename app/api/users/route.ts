import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifySession } from '@/lib/auth'
import { getCookieName } from '@/lib/auth'
import { getSupabaseAdmin } from '@/lib/supabase-server'
import bcrypt from 'bcryptjs'

export type AppUser = {
  id: string
  name: string
  email: string
  role: string
  created_at: string
  updated_at: string
}

async function getSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(getCookieName())?.value
  if (!token) return null
  return verifySession(token)
}

/** GET: List all users (no password_hash). Admin only for consistency; adjust if editors can view. */
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await getSupabaseAdmin()
    .from('app_users')
    .select('id, name, email, role, created_at, updated_at')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Users list error:', error)
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 })
  }
  return NextResponse.json({ users: data })
}

/** POST: Create user. Admin only. Body: { name, email, password, role } */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Only Admin can add users' }, { status: 403 })
  }

  const body = await request.json()
  const { name, email, password, role } = body
  if (!name || !email || !password || !role) {
    return NextResponse.json({ error: 'Name, email, password and role required' }, { status: 400 })
  }
  const r = (role as string).toLowerCase()
  if (!['admin', 'editor', 'viewer'].includes(r)) {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
  }

  const password_hash = await bcrypt.hash(password, 10)
  const { data: user, error } = await getSupabaseAdmin()
    .from('app_users')
    .insert({
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      password_hash,
      role: r,
    })
    .select('id, name, email, role, created_at, updated_at')
    .single()

  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'Email already exists' }, { status: 409 })
    console.error('Create user error:', error)
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 })
  }

  if (user && Array.isArray(body.permissions)) {
    const isViewer = r === 'viewer'
    for (const p of body.permissions) {
      if (!p?.page_key) continue
      await getSupabaseAdmin().from('user_permissions').insert({
        user_id: user.id,
        page_key: p.page_key,
        can_view: !!p.can_view,
        can_edit: isViewer ? false : !!p.can_edit,
        can_delete: isViewer ? false : !!p.can_delete,
      })
    }
  }

  return NextResponse.json({ user })
}
