import { getSession } from './demoAuth'

export type DemoResource =
  | 'products'
  | 'sizeCharts'
  | 'posStock'
  | 'strStock'
  | 'sizeVariants'
  | 'measurementFields'
  | 'businessProfile'
  | 'users'
  | 'seeded'

const KEY_PREFIX = 'demo:trends-wd-size-chart:user'

export function storageKey(userId: string, resource: DemoResource): string {
  return `${KEY_PREFIX}:${userId}:${resource}`
}

export function readJson<T>(userId: string, resource: DemoResource, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(storageKey(userId, resource))
    if (raw == null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeJson<T>(userId: string, resource: DemoResource, value: T): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(storageKey(userId, resource), JSON.stringify(value))
  } catch {
    // ignore quota / private mode
  }
}

export function removeResource(userId: string, resource: DemoResource): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(storageKey(userId, resource))
  } catch {
    // ignore
  }
}

const ALL_RESOURCES: DemoResource[] = [
  'products',
  'sizeCharts',
  'posStock',
  'strStock',
  'sizeVariants',
  'measurementFields',
  'businessProfile',
  'users',
  'seeded',
]

export function clearUserSandbox(userId: string): void {
  for (const resource of ALL_RESOURCES) {
    removeResource(userId, resource)
  }
}

export function isSeeded(userId: string): boolean {
  return readJson<boolean>(userId, 'seeded', false) === true
}

function runSeed(userId: string): void {
  // Lazy load avoids circular init: store ↔ seed ↔ domain libs
  const seed = require('./demoSeed') as typeof import('./demoSeed')
  seed.seedDemoData(userId)
  writeJson(userId, 'seeded', true)
}

export function ensureSeeded(userId: string): void {
  if (typeof window === 'undefined') return
  if (isSeeded(userId)) return
  runSeed(userId)
}

export function resetDemoData(userId: string): void {
  clearUserSandbox(userId)
  runSeed(userId)
}

/** Current signed-in user id, or null. */
export function currentUserId(): string | null {
  return getSession()?.user?.id ?? null
}

export function requireUserId(): string {
  const id = currentUserId()
  if (!id) throw new Error('Not signed in.')
  return id
}

export function newId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}
