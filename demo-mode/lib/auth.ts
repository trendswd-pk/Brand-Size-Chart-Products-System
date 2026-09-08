/** Demo Mode: JWT/cookie auth is disabled. Use demoAuth (localStorage). */
export type SessionPayload = {
  userId: string
  email: string
  name: string
  role: 'admin' | 'editor' | 'viewer'
  exp: number
}

export async function signSession(_payload: Omit<SessionPayload, 'exp'>): Promise<string> {
  throw new Error('Demo Mode: server auth disabled')
}

export async function verifySession(_token: string): Promise<SessionPayload | null> {
  return null
}

export function getCookieName() {
  return 'demo_session_unused'
}

export function getCookieMaxAge() {
  return 0
}
