import { SignJWT, jwtVerify } from 'jose'

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'courier-dashboard-secret-change-in-production'
)
const COOKIE_NAME = 'courier_session'
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7 // 7 days

export type SessionPayload = {
  userId: string
  email: string
  name: string
  role: 'admin' | 'editor' | 'viewer'
  exp: number
}

export async function signSession(payload: Omit<SessionPayload, 'exp'>): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime(`${COOKIE_MAX_AGE}s`)
    .sign(JWT_SECRET)
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    return payload as unknown as SessionPayload
  } catch {
    return null
  }
}

export function getCookieName() {
  return COOKIE_NAME
}

export function getCookieMaxAge() {
  return COOKIE_MAX_AGE
}
