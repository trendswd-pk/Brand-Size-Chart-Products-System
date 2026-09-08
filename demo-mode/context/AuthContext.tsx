'use client'

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react'
import {
  getSession,
  login as demoLogin,
  logout as demoLogout,
  type DemoSessionUser,
} from '@/lib/demoAuth'
import { ensureSeeded, resetDemoData as resetDemoStore } from '@/lib/demoStore'
import { invalidatePosStockCache } from '@/lib/posStock'

export type UserRole = 'admin' | 'editor' | 'viewer'

export type User = {
  id: string
  name: string
  email: string
  role: UserRole
}

export type PermissionEntry = {
  page_key: string
  can_view: boolean
  can_edit: boolean
  can_delete: boolean
}

type SessionResponse = {
  user?: User | null
  permissions?: PermissionEntry[] | null
}

type AuthContextValue = {
  user: User | null
  permissions: PermissionEntry[] | null
  loading: boolean
  login: (email: string, password: string) => Promise<{ error?: string; user?: User; permissions?: PermissionEntry[] | null }>
  logout: () => Promise<void>
  refreshSession: () => Promise<SessionResponse>
  resetDemoData: () => void
  isAdmin: boolean
  canAddUser: boolean
  canView: (pageKey: string) => boolean
  canEdit: (pageKey: string) => boolean
  canDelete: (pageKey: string) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

function toUser(sessionUser: DemoSessionUser): User {
  return {
    id: sessionUser.id,
    name: sessionUser.name,
    email: sessionUser.email,
    role: sessionUser.role,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [permissions, setPermissions] = useState<PermissionEntry[] | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshSession = useCallback(async (): Promise<SessionResponse> => {
    try {
      const session = getSession()
      if (!session?.user) {
        setUser(null)
        setPermissions(null)
        return { user: null, permissions: null }
      }
      ensureSeeded(session.user.id)
      const nextUser = toUser(session.user)
      const nextPerms = session.permissions ?? null
      setUser(nextUser)
      setPermissions(nextPerms)
      return { user: nextUser, permissions: nextPerms }
    } catch {
      setUser(null)
      setPermissions(null)
      return { user: null, permissions: null }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshSession()
  }, [refreshSession])

  const login = useCallback(async (email: string, password: string) => {
    const result = demoLogin(email, password)
    if ('error' in result) return { error: result.error }
    ensureSeeded(result.user.id)
    invalidatePosStockCache()
    setUser(toUser(result.user))
    setPermissions(result.permissions)
    setLoading(false)
    return { user: toUser(result.user), permissions: result.permissions }
  }, [])

  const logout = useCallback(async () => {
    demoLogout()
    invalidatePosStockCache()
    setUser(null)
    setPermissions(null)
  }, [])

  const resetDemoData = useCallback(() => {
    const session = getSession()
    if (!session?.user?.id) return
    resetDemoStore(session.user.id)
    invalidatePosStockCache()
    window.location.reload()
  }, [])

  const canView = useCallback(
    (pageKey: string) => {
      if (user?.role === 'admin') return true
      const p = permissions?.find((x) => x.page_key === pageKey)
      return !!p?.can_view
    },
    [user?.role, permissions]
  )

  const canEdit = useCallback(
    (pageKey: string) => {
      if (user?.role === 'admin') return true
      if (user?.role === 'viewer') return false
      const p = permissions?.find((x) => x.page_key === pageKey)
      return !!p?.can_edit
    },
    [user?.role, permissions]
  )

  const canDelete = useCallback(
    (pageKey: string) => {
      if (user?.role === 'admin') return true
      if (user?.role === 'viewer') return false
      const p = permissions?.find((x) => x.page_key === pageKey)
      return !!p?.can_delete
    },
    [user?.role, permissions]
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      permissions,
      loading,
      login,
      logout,
      refreshSession,
      resetDemoData,
      isAdmin: user?.role === 'admin',
      canAddUser: user?.role === 'admin',
      canView,
      canEdit,
      canDelete,
    }),
    [user, permissions, loading, login, logout, refreshSession, resetDemoData, canView, canEdit, canDelete]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
