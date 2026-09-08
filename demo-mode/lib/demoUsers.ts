import { PAGE_KEYS, type PageKey, type PermissionRow } from './permissions'

export type DemoUserRole = 'admin' | 'editor' | 'viewer'

export type DemoUser = {
  id: string
  name: string
  email: string
  password: string
  role: DemoUserRole
}

function allPermissions(
  can_view: boolean,
  can_edit: boolean,
  can_delete: boolean,
  except?: PageKey[]
): PermissionRow[] {
  const skip = new Set(except ?? [])
  return PAGE_KEYS.map(({ key }) => {
    if (skip.has(key)) {
      return { page_key: key, can_view: false, can_edit: false, can_delete: false }
    }
    return { page_key: key, can_view, can_edit, can_delete }
  })
}

/** Fixed demo accounts — passwords never leave the browser. */
export const DEMO_USERS: DemoUser[] = [
  {
    id: 'demo-admin',
    name: 'Demo Admin',
    email: 'admin@admin.com',
    password: 'admin123',
    role: 'admin',
  },
  {
    id: 'demo-editor',
    name: 'Demo Editor',
    email: 'editor@demo.com',
    password: 'demo123',
    role: 'editor',
  },
  {
    id: 'demo-viewer',
    name: 'Demo Viewer',
    email: 'viewer@demo.com',
    password: 'view123',
    role: 'viewer',
  },
]

export function permissionsForRole(role: DemoUserRole): PermissionRow[] {
  if (role === 'admin') {
    return allPermissions(true, true, true)
  }
  if (role === 'editor') {
    // View + edit everywhere except Users & Access (no access).
    return allPermissions(true, true, false, ['settings-users-access'])
  }
  // Viewer: view only on main app pages; no Users & Access.
  return allPermissions(true, false, false, ['settings-users-access'])
}

export function findDemoUserByEmail(email: string): DemoUser | undefined {
  const normalized = email.trim().toLowerCase()
  return DEMO_USERS.find((u) => u.email.toLowerCase() === normalized)
}

export function findDemoUserById(id: string): DemoUser | undefined {
  return DEMO_USERS.find((u) => u.id === id)
}
