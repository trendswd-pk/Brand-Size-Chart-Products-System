import { ensureSeeded, newId, readJson, requireUserId, writeJson } from './demoStore'
import type { DemoAppUser } from './demoSeed'
import type { PermissionRow } from './permissions'
import { PAGE_KEYS } from './permissions'
import { getSession } from './demoAuth'

export type { DemoAppUser }

function loadUsers(userId: string): DemoAppUser[] {
  ensureSeeded(userId)
  return readJson<DemoAppUser[]>(userId, 'users', [])
}

function saveUsers(userId: string, users: DemoAppUser[]): void {
  writeJson(userId, 'users', users)
}

function emptyPermissions(): PermissionRow[] {
  return PAGE_KEYS.map(({ key }) => ({
    page_key: key,
    can_view: false,
    can_edit: false,
    can_delete: false,
  }))
}

export async function listDemoAppUsers(): Promise<DemoAppUser[]> {
  const userId = requireUserId()
  const session = getSession()
  const users = loadUsers(userId)
  // Include current admin in the list for the Users & Access UI.
  if (session?.user?.role === 'admin' && !users.some((u) => u.id === session.user.id)) {
    return [
      {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        role: 'admin',
        permissions: emptyPermissions().map((p) => ({
          ...p,
          can_view: true,
          can_edit: true,
          can_delete: true,
        })),
        created_at: '2026-09-01T10:00:00.000Z',
        updated_at: '2026-09-01T10:00:00.000Z',
      },
      ...users,
    ]
  }
  return users
}

export async function getDemoAppUser(
  id: string
): Promise<{ user: DemoAppUser; permissions: PermissionRow[] }> {
  const users = await listDemoAppUsers()
  const user = users.find((u) => u.id === id)
  if (!user) throw new Error('User not found')
  return {
    user,
    permissions: user.permissions?.length ? user.permissions : emptyPermissions(),
  }
}

export async function createDemoAppUser(input: {
  name: string
  email: string
  password: string
  role: string
  permissions: PermissionRow[]
}): Promise<DemoAppUser> {
  const adminId = requireUserId()
  const users = loadUsers(adminId)
  const email = input.email.trim().toLowerCase()
  if (users.some((u) => u.email.toLowerCase() === email)) {
    throw new Error('A user with this email already exists.')
  }
  const now = new Date().toISOString()
  const user: DemoAppUser = {
    id: newId('user'),
    name: input.name.trim(),
    email,
    role: (input.role as DemoAppUser['role']) || 'viewer',
    password: input.password,
    permissions: input.permissions,
    created_at: now,
    updated_at: now,
  }
  users.push(user)
  saveUsers(adminId, users)
  return user
}

export async function updateDemoAppUser(
  id: string,
  input: {
    name?: string
    role?: string
    password?: string
    permissions?: PermissionRow[]
  }
): Promise<DemoAppUser> {
  const adminId = requireUserId()
  const users = loadUsers(adminId)
  const idx = users.findIndex((u) => u.id === id)
  if (idx < 0) {
    // Current admin row is virtual — ignore edits to self in sandbox list.
    throw new Error('User not found in demo sandbox (fixed demo accounts are read-only here).')
  }
  const updated: DemoAppUser = {
    ...users[idx],
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.role !== undefined ? { role: input.role as DemoAppUser['role'] } : {}),
    ...(input.password ? { password: input.password } : {}),
    ...(input.permissions ? { permissions: input.permissions } : {}),
    updated_at: new Date().toISOString(),
  }
  users[idx] = updated
  saveUsers(adminId, users)
  return updated
}

export async function deleteDemoAppUser(id: string): Promise<void> {
  const adminId = requireUserId()
  if (id === adminId) throw new Error('You cannot delete your own account.')
  const users = loadUsers(adminId).filter((u) => u.id !== id)
  saveUsers(adminId, users)
}
