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

type SessionResponse = {
  user?: User | null
  permissions?: PermissionEntry[] | null
}

let authMeInflight: Promise<SessionResponse> | null = null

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

type AuthContextValue = {
  user: User | null
  permissions: PermissionEntry[] | null
  loading: boolean
  login: (email: string, password: string) => Promise<{ error?: string; user?: User; permissions?: PermissionEntry[] | null }>
  logout: () => Promise<void>
  refreshSession: () => Promise<SessionResponse>
  isAdmin: boolean
  canAddUser: boolean
  canView: (pageKey: string) => boolean
  canEdit: (pageKey: string) => boolean
  canDelete: (pageKey: string) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [permissions, setPermissions] = useState<PermissionEntry[] | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshSession = useCallback(async (): Promise<SessionResponse> => {
    try {
      const req =
        authMeInflight ??
        (async () => {
          const res = await fetch('/api/auth/me', { credentials: 'include' })
          return (await res.json()) as SessionResponse
        })()
      if (!authMeInflight) {
        authMeInflight = req
        req.finally(() => {
          if (authMeInflight === req) authMeInflight = null
        })
      }
      const data = await req
      setUser(data.user ?? null)
      setPermissions(data.permissions ?? null)
      return data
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

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok) return { error: data.error || 'Login failed' }
      const session = await refreshSession()
      const user = session.user ?? data.user
      return { user, permissions: session.permissions ?? null }
    },
    [refreshSession]
  )

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    setUser(null)
    setPermissions(null)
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
      isAdmin: user?.role === 'admin',
      canAddUser: user?.role === 'admin',
      canView,
      canEdit,
      canDelete,
    }),
    [user, permissions, loading, login, logout, refreshSession, canView, canEdit, canDelete]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
