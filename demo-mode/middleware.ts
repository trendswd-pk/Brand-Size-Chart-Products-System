import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/** Demo Mode: auth is client-side (localStorage). Middleware is a no-op. */
export function middleware(_request: NextRequest) {
  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
