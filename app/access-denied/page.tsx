'use client'

import { useAuth } from '@/context/AuthContext'
import { getFirstViewablePath } from '@/lib/permissions'
import { useRouter } from 'next/navigation'

export default function AccessDeniedPage() {
  const router = useRouter()
  const { user, permissions, canView, logout } = useAuth()
  const fallback = getFirstViewablePath(canView)

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Access denied</h1>
        <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
          {user
            ? 'You do not have permission to view this page. Contact an administrator if you need access.'
            : 'You must sign in to continue.'}
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {fallback && fallback !== '/access-denied' ? (
            <button
              type="button"
              onClick={() => router.replace(fallback)}
              className="rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
            >
              Go to your page
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void logout().then(() => router.replace('/login'))}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            Sign out
          </button>
        </div>
        {user && permissions?.length === 0 ? (
          <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
            No pages are assigned to your account yet.
          </p>
        ) : null}
      </div>
    </div>
  )
}
