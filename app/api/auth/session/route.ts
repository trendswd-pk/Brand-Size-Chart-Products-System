import { NextRequest, NextResponse } from 'next/server'
import { getCookieName } from '@/lib/auth'
import { verifySession } from '@/lib/auth'

export async function GET(request: NextRequest) {
  const token = request.cookies.get(getCookieName())?.value
  if (!token) {
    return NextResponse.json({ user: null })
  }
  const session = await verifySession(token)
  if (!session) {
    return NextResponse.json({ user: null })
  }
  return NextResponse.json({
    user: {
      id: session.userId,
      email: session.email,
      name: session.name,
      role: session.role,
    },
  })
}
