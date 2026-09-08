'use client'

import { useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { useBusinessProfile } from '@/context/BusinessProfileContext'
import BusinessBrandMark from '@/components/BusinessBrandMark'
import { resolveAuthRedirectPath } from '@/lib/permissions'
import { DEMO_USERS } from '@/lib/demoUsers'

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { login, user, permissions, loading } = useAuth()
  const { profile: businessProfile } = useBusinessProfile()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const redirect = searchParams.get('redirect') || '/'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const result = await login(email.trim(), password)
      if (result.error) {
        setError(result.error)
        return
      }
      const target = resolveAuthRedirectPath(redirect, result.user ?? null, result.permissions ?? null)
      router.push(target)
      router.refresh()
    } finally {
      setSubmitting(false)
    }
  }

  const fillAccount = async (accountEmail: string, accountPassword: string, autoSubmit = true) => {
    setEmail(accountEmail)
    setPassword(accountPassword)
    setError('')
    if (!autoSubmit) return
    setSubmitting(true)
    try {
      const result = await login(accountEmail, accountPassword)
      if (result.error) {
        setError(result.error)
        return
      }
      const target = resolveAuthRedirectPath(redirect, result.user ?? null, result.permissions ?? null)
      router.push(target)
      router.refresh()
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900">
        <p className="text-gray-600 dark:text-gray-400">Loading…</p>
      </div>
    )
  }
  if (user) {
    router.replace(resolveAuthRedirectPath(redirect, user, permissions))
    return null
  }

  const roleLabel: Record<string, string> = {
    admin: 'Admin',
    editor: 'Editor',
    viewer: 'Viewer',
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900 px-4 py-8">
      <div className="w-full max-w-sm rounded-xl bg-white dark:bg-gray-800 shadow-lg border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex flex-col items-center gap-3 mb-4">
          <BusinessBrandMark
            businessName={businessProfile.businessName}
            logoUrl={businessProfile.logoUrl}
            size="md"
          />
          <h1 className="text-xl font-bold text-center text-primary-600 dark:text-primary-400">
            {businessProfile.businessName}
          </h1>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 px-2.5 py-1 rounded">
            Demo Mode
          </p>
        </div>
        <p className="text-center text-gray-600 dark:text-gray-400 text-sm mb-4">
          Sign in to continue
        </p>

        <div className="space-y-2 mb-5">
          {DEMO_USERS.map((account) => (
            <button
              key={account.id}
              type="button"
              disabled={submitting}
              onClick={() => fillAccount(account.email, account.password, true)}
              className="w-full text-left rounded-lg border border-gray-200 dark:border-gray-600 px-3 py-2.5 hover:border-primary-400 hover:bg-primary-50/60 dark:hover:bg-gray-700/80 transition-colors disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {roleLabel[account.role] ?? account.role}
                </span>
                <span className="text-[11px] text-primary-600 dark:text-primary-400 font-medium">
                  Use account
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">{account.email}</p>
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded">
              {error}
            </p>
          )}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder="admin@admin.com"
              required
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder="••••••••"
              required
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2 px-4 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-medium rounded-md transition-colors"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900">
        <p className="text-gray-600 dark:text-gray-400">Loading…</p>
      </div>
    }>
      <LoginForm />
    </Suspense>
  )
}
