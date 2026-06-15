import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getCookieName } from '@/lib/auth'
import { verifySession } from '@/lib/auth'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get(getCookieName())?.value
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const session = await verifySession(token)
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { currentPassword, newPassword } = body
    if (!currentPassword || !newPassword || typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return NextResponse.json({ error: 'Current password and new password required' }, { status: 400 })
    }
    const trimmedNew = newPassword.trim()
    if (trimmedNew.length < 6) {
      return NextResponse.json({ error: 'New password must be at least 6 characters' }, { status: 400 })
    }

    const { data: user, error } = await getSupabaseAdmin()
      .from('app_users')
      .select('id, password_hash')
      .eq('id', session.userId)
      .single()

    if (error || !user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const valid = await bcrypt.compare(currentPassword, user.password_hash)
    if (!valid) {
      return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 })
    }

    const password_hash = await bcrypt.hash(trimmedNew, 10)
    const { error: updateError } = await getSupabaseAdmin()
      .from('app_users')
      .update({ password_hash, updated_at: new Date().toISOString() })
      .eq('id', session.userId)

    if (updateError) {
      console.error('Change password error:', updateError)
      return NextResponse.json({ error: 'Failed to update password' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('Change password error:', e)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}
