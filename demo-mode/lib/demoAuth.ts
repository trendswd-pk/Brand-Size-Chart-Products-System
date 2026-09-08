import {
  DEMO_USERS,
  findDemoUserByEmail,
  findDemoUserById,
  permissionsForRole,
  type DemoUser,
  type DemoUserRole,
} from './demoUsers'
import type { PermissionRow } from './permissions'

export const DEMO_SESSION_KEY = 'demo:trends-wd-size-chart:session'
const PASSWORD_OVERRIDES_KEY = 'demo:trends-wd-size-chart:password-overrides'

export type DemoSessionUser = {
  id: string
  name: string
  email: string
  role: DemoUserRole
}

export type DemoSession = {
  user: DemoSessionUser
  permissions: PermissionRow[]
}

function readPasswordOverrides(): Record<string, string> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(PASSWORD_OVERRIDES_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, string>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writePasswordOverrides(map: Record<string, string>): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(PASSWORD_OVERRIDES_KEY, JSON.stringify(map))
  } catch {
    // ignore
  }
}

function effectivePassword(user: DemoUser): string {
  const overrides = readPasswordOverrides()
  return overrides[user.id] ?? user.password
}

export function getSession(): DemoSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DemoSession
    if (!parsed?.user?.id || !parsed?.user?.email) return null
    return parsed
  } catch {
    return null
  }
}

export function setSession(session: DemoSession): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(session))
  } catch {
    // ignore
  }
}

export function clearSession(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(DEMO_SESSION_KEY)
  } catch {
    // ignore
  }
}

export function login(
  email: string,
  password: string
): { user: DemoSessionUser; permissions: PermissionRow[] } | { error: string } {
  const account = findDemoUserByEmail(email)
  if (!account || effectivePassword(account) !== password) {
    return { error: 'Invalid email or password' }
  }
  const permissions = permissionsForRole(account.role)
  const user: DemoSessionUser = {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
  }
  setSession({ user, permissions })
  return { user, permissions }
}

export function logout(): void {
  clearSession()
}

/** Demo-only password change for fixed accounts (stored as local overrides). */
export function changeDemoPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): { ok: true } | { error: string } {
  const account = findDemoUserById(userId)
  if (!account) return { error: 'User not found.' }
  if (effectivePassword(account) !== currentPassword) {
    return { error: 'Current password is incorrect.' }
  }
  if (newPassword.trim().length < 6) {
    return { error: 'New password must be at least 6 characters.' }
  }
  const overrides = readPasswordOverrides()
  overrides[userId] = newPassword.trim()
  writePasswordOverrides(overrides)
  return { ok: true }
}

export function requireSessionUserId(): string {
  const session = getSession()
  if (!session?.user?.id) throw new Error('Not signed in.')
  return session.user.id
}

export { DEMO_USERS }
