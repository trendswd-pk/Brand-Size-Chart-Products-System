'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { PAGE_KEYS, getFirstViewablePath, type PermissionRow } from '@/lib/permissions'
import { Pencil, Trash2, UserPlus } from 'lucide-react'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalHeader,
  FormModalBody,
  FormModalFooter,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
  formModalDangerButtonClass,
} from '@/components/FormModal'
import FieldInfoIcon from '@/components/FieldInfoIcon'

const inputClass =
  'box-border h-10 w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

type UserRow = {
  id: string
  name: string
  email: string
  role: string
  created_at: string
  updated_at: string
}

const ROLES = ['Admin', 'Editor', 'Viewer'] as const

const roleBadgeClass =
  'inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-primary-100 dark:bg-primary-900/40 text-primary-800 dark:text-primary-200 capitalize'

export default function UsersAccessPage() {
  const router = useRouter()
  const { user: currentUser, canAddUser, canView, loading: authLoading } = useAuth()
  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'Admin' | 'Editor' | 'Viewer'>('Viewer')
  const [permissions, setPermissions] = useState<PermissionRow[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/users', { credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load users')
      setUsers(data.users ?? [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (currentUser?.role !== 'admin') {
      const target = getFirstViewablePath(canView) ?? '/access-denied'
      router.replace(target)
      return
    }
    fetchUsers()
  }, [authLoading, currentUser?.role, router, fetchUsers, canView])

  const openAddModal = () => {
    setFormError(null)
    setEditingId(null)
    setName('')
    setEmail('')
    setPassword('')
    setRole('Viewer')
    setPermissions(
      PAGE_KEYS.map(({ key }) => ({
        page_key: key,
        can_view: false,
        can_edit: false,
        can_delete: false,
      }))
    )
    setModalOpen(true)
  }

  const openEditModal = async (id: string) => {
    setFormError(null)
    setEditingId(id)
    setPassword('')
    try {
      const res = await fetch(`/api/users/${id}`, { credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load user')
      const u = data.user
      setName(u.name ?? '')
      setEmail(u.email ?? '')
      setRole(
        ROLES.includes(u.role?.charAt(0)?.toUpperCase() + u.role?.slice(1))
          ? (u.role.charAt(0).toUpperCase() + u.role.slice(1)) as 'Admin' | 'Editor' | 'Viewer'
          : 'Viewer'
      )
      const perms: PermissionRow[] = (data.permissions ?? []).length
        ? (data.permissions as PermissionRow[])
        : PAGE_KEYS.map(({ key }) => ({
            page_key: key,
            can_view: false,
            can_edit: false,
            can_delete: false,
          }))
      const byKey = Object.fromEntries(perms.map((p) => [p.page_key, p]))
      const isViewerUser = (u.role ?? '').toLowerCase() === 'viewer'
      setPermissions(
        PAGE_KEYS.map(({ key }) => ({
          page_key: key,
          can_view: byKey[key]?.can_view ?? false,
          can_edit: isViewerUser ? false : (byKey[key]?.can_edit ?? false),
          can_delete: isViewerUser ? false : (byKey[key]?.can_delete ?? false),
        }))
      )
      setModalOpen(true)
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to load user')
    }
  }

  const closeModal = () => {
    setModalOpen(false)
    setEditingId(null)
    setFormError(null)
  }

  const isViewerRole = role === 'Viewer'

  const setPerm = (pageKey: string, field: 'can_view' | 'can_edit' | 'can_delete', value: boolean) => {
    if (isViewerRole && (field === 'can_edit' || field === 'can_delete')) return
    setPermissions((prev) =>
      prev.map((p) => (p.page_key === pageKey ? { ...p, [field]: value } : p))
    )
  }

  const setAllForPage = (pageKey: string, view: boolean, edit: boolean, del: boolean) => {
    const finalEdit = isViewerRole ? false : edit
    const finalDel = isViewerRole ? false : del
    setPermissions((prev) =>
      prev.map((p) =>
        p.page_key === pageKey
          ? { ...p, can_view: view, can_edit: finalEdit, can_delete: finalDel }
          : p
      )
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setSubmitting(true)
    try {
      const roleLower = role.toLowerCase()
      const permsToSave =
        roleLower === 'viewer'
          ? permissions.map((p) => ({ ...p, can_edit: false, can_delete: false }))
          : permissions
      if (editingId) {
        const res = await fetch(`/api/users/${editingId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            name: name.trim(),
            role: roleLower,
            ...(password ? { password } : {}),
            permissions: permsToSave,
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to update user')
      } else {
        if (!password.trim()) throw new Error('Password is required for new users')
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password: password.trim(),
            role: roleLower,
            permissions: permsToSave,
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to create user')
      }
      await fetchUsers()
      closeModal()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    setFormError(null)
    try {
      const res = await fetch(`/api/users/${id}`, { method: 'DELETE', credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to delete user')
      setDeleteConfirmId(null)
      await fetchUsers()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete user')
    }
  }

  if (authLoading || currentUser?.role !== 'admin') {
    return (
      <div className="p-4 lg:p-8 flex items-center justify-center min-h-[200px]">
        <p className="text-gray-500 dark:text-gray-400">
          {authLoading ? 'Loading…' : 'Redirecting…'}
        </p>
      </div>
    )
  }

  const renderUserActions = (u: UserRow) => {
    if (currentUser?.id === u.id) {
      return <span className="text-gray-400 dark:text-gray-500 text-xs shrink-0">(you)</span>
    }
    return (
      <div className="flex items-center justify-end gap-1 shrink-0">
        <button
          type="button"
          onClick={() => openEditModal(u.id)}
          className="p-2 rounded-md text-gray-600 dark:text-gray-300 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500"
          aria-label={`Edit ${u.name}`}
        >
          <Pencil className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setDeleteConfirmId(u.id)}
          className="p-2 rounded-md text-red-600 hover:text-red-800 hover:bg-red-50 dark:hover:bg-red-950/30 focus:outline-none focus:ring-2 focus:ring-red-500"
          aria-label={`Delete ${u.name}`}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    )
  }

  const permissionsEditor = (
    <div className="border-t border-gray-200 dark:border-gray-600 pt-4">
      <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-3">
        Page access (View / Edit / Delete)
        {isViewerRole && (
          <span className="ml-2 text-xs font-normal text-amber-600 dark:text-amber-400">
            — Viewer: only View is used
          </span>
        )}
      </h3>

      <div className="lg:hidden space-y-2">
        {PAGE_KEYS.map(({ key, label }) => {
          const p = permissions.find((x) => x.page_key === key)
          const view = p?.can_view ?? false
          const edit = p?.can_edit ?? false
          const del = p?.can_delete ?? false
          return (
            <div
              key={key}
              className="rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/40 px-3 py-2.5"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-gray-800 dark:text-gray-200 min-w-0 truncate">{label}</span>
                <button
                  type="button"
                  onClick={() => setAllForPage(key, true, !isViewerRole, !isViewerRole)}
                  className="text-xs text-primary-600 dark:text-primary-400 hover:underline shrink-0"
                >
                  All
                </button>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-gray-700 dark:text-gray-300">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={view}
                    onChange={(e) => setPerm(key, 'can_view', e.target.checked)}
                    className="rounded border-gray-300 dark:border-gray-600 text-primary-600 focus:ring-primary-500"
                  />
                  View
                </label>
                <label className={`inline-flex items-center gap-2 ${isViewerRole ? 'opacity-50' : ''}`}>
                  <input
                    type="checkbox"
                    checked={edit}
                    disabled={isViewerRole}
                    onChange={(e) => setPerm(key, 'can_edit', e.target.checked)}
                    className="rounded border-gray-300 dark:border-gray-600 text-primary-600 focus:ring-primary-500 disabled:cursor-not-allowed"
                  />
                  Edit
                </label>
                <label className={`inline-flex items-center gap-2 ${isViewerRole ? 'opacity-50' : ''}`}>
                  <input
                    type="checkbox"
                    checked={del}
                    disabled={isViewerRole}
                    onChange={(e) => setPerm(key, 'can_delete', e.target.checked)}
                    className="rounded border-gray-300 dark:border-gray-600 text-primary-600 focus:ring-primary-500 disabled:cursor-not-allowed"
                  />
                  Delete
                </label>
              </div>
            </div>
          )
        })}
      </div>

      <div className="hidden lg:block rounded-lg border border-gray-200 dark:border-gray-600 overflow-hidden">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th className="px-3 py-2 text-left font-medium text-gray-700 dark:text-gray-300">Page</th>
              <th className="px-3 py-2 text-center font-medium text-gray-700 dark:text-gray-300">View</th>
              <th className="px-3 py-2 text-center font-medium text-gray-700 dark:text-gray-300">Edit</th>
              <th className="px-3 py-2 text-center font-medium text-gray-700 dark:text-gray-300">Delete</th>
              <th className="px-3 py-2 text-right font-medium text-gray-700 dark:text-gray-300">All</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-600">
            {PAGE_KEYS.map(({ key, label }) => {
              const p = permissions.find((x) => x.page_key === key)
              const view = p?.can_view ?? false
              const edit = p?.can_edit ?? false
              const del = p?.can_delete ?? false
              return (
                <tr key={key} className="bg-white dark:bg-gray-800">
                  <td className="px-3 py-2 text-gray-800 dark:text-gray-200">{label}</td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={view}
                      onChange={(e) => setPerm(key, 'can_view', e.target.checked)}
                      className="rounded border-gray-300 dark:border-gray-600 text-primary-600 focus:ring-primary-500"
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={edit}
                      disabled={isViewerRole}
                      onChange={(e) => setPerm(key, 'can_edit', e.target.checked)}
                      className="rounded border-gray-300 dark:border-gray-600 text-primary-600 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      title={isViewerRole ? 'Viewer role cannot have Edit' : undefined}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={del}
                      disabled={isViewerRole}
                      onChange={(e) => setPerm(key, 'can_delete', e.target.checked)}
                      className="rounded border-gray-300 dark:border-gray-600 text-primary-600 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      title={isViewerRole ? 'Viewer role cannot have Delete' : undefined}
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => setAllForPage(key, true, !isViewerRole, !isViewerRole)}
                      className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                    >
                      All
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )

  const userForm = (
    <form id="user-form" onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          className={inputClass}
          required
        />
      </div>
      <div>
        <div className="mb-1 flex items-center gap-1.5">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Email</label>
          {editingId ? (
            <FieldInfoIcon ariaLabel="Email help" title="Email cannot be changed">
              Email cannot be changed.
            </FieldInfoIcon>
          ) : null}
        </div>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="user@example.com"
          className={inputClass}
          readOnly={!!editingId}
          required
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Role</label>
        <select
          value={role}
          onChange={(e) => {
            const newRole = e.target.value as 'Admin' | 'Editor' | 'Viewer'
            setRole(newRole)
            if (newRole === 'Viewer') {
              setPermissions((prev) => prev.map((p) => ({ ...p, can_edit: false, can_delete: false })))
            }
          }}
          className={inputClass}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        {isViewerRole && (
          <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
            Viewer can only have View access; Edit and Delete are not allowed.
          </p>
        )}
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          Password {editingId && '(leave blank to keep current)'}
        </label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={editingId ? '••••••••' : 'New user password'}
          className={inputClass}
          required={!editingId}
          minLength={6}
        />
      </div>
      {permissionsEditor}
    </form>
  )

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-4 lg:mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl lg:text-3xl font-bold text-gray-800 dark:text-gray-100 min-w-0 truncate">Users and Access</h1>
        {canAddUser && (
          <>
            <button
              type="button"
              onClick={openAddModal}
              className="lg:hidden p-2.5 bg-primary-600 text-white rounded-md hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 shrink-0"
              aria-label="Add User"
            >
              <UserPlus className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="hidden lg:inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white font-medium rounded-md hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-900"
            >
              <UserPlus className="w-4 h-4" />
              Add User
            </button>
          </>
        )}
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 rounded-md text-sm">
          {error}
        </div>
      )}

      {modalOpen && (
        <div className={formModalOverlayClass} onClick={closeModal} role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
          <div className={`${formModalPanelClass} max-w-2xl`} onClick={(e) => e.stopPropagation()}>
            <FormModalHeader
              titleId="user-modal-title"
              title={editingId ? 'Edit User' : 'Add User'}
              onClose={closeModal}
            />
            <FormModalBody>
              {formError && (
                <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 rounded-md text-sm">
                  {formError}
                </div>
              )}
              {userForm}
            </FormModalBody>
            <FormModalFooter>
              <button
                type="submit"
                form="user-form"
                disabled={submitting}
                className={formModalPrimaryButtonClass}
              >
                {submitting ? (editingId ? 'Saving…' : 'Adding…') : editingId ? 'Save' : 'Add User'}
              </button>
              <button
                type="button"
                onClick={closeModal}
                className={formModalSecondaryButtonClass}
              >
                Cancel
              </button>
            </FormModalFooter>
          </div>
        </div>
      )}

      {/* Mobile cards */}
      <div className={`space-y-3 lg:hidden ${loading ? 'opacity-70 pointer-events-none' : ''}`}>
        {loading ? (
          Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="rounded-xl border border-gray-100 bg-white p-4 shadow-md dark:border-gray-700 dark:bg-gray-800 animate-pulse">
              <div className="mb-2 h-5 w-32 rounded bg-gray-200 dark:bg-gray-600" />
              <div className="h-4 w-full rounded bg-gray-100 dark:bg-gray-700/50" />
              <div className="mt-2 h-5 w-16 rounded bg-gray-100 dark:bg-gray-700/50" />
            </div>
          ))
        ) : users.length === 0 ? (
          <div className="rounded-xl border border-gray-100 bg-white px-4 py-8 text-center text-sm text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            No users yet. Tap + to add one (Admin only).
          </div>
        ) : (
          users.map((u) => (
            <div
              key={u.id}
              className="rounded-xl border border-gray-100 bg-white p-4 shadow-md dark:border-gray-700 dark:bg-gray-800"
            >
              <div className="mb-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 truncate">{u.name}</h2>
                  <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-300 break-all">{u.email}</p>
                </div>
                {renderUserActions(u)}
              </div>
              <span className={roleBadgeClass}>{u.role}</span>
            </div>
          ))
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden lg:block bg-white dark:bg-gray-800 rounded-xl shadow overflow-hidden border border-gray-200 dark:border-gray-700">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-600">
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Email
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Role
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-600">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-gray-500 dark:text-gray-400">
                    Loading…
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-gray-500 dark:text-gray-400">
                    No users yet. Add one with the button above (Admin only).
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">
                      {u.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-300">
                      {u.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={roleBadgeClass}>{u.role}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                      {renderUserActions(u)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {deleteConfirmId && (() => {
        const userToDelete = users.find((u) => u.id === deleteConfirmId)
        return (
          <div className={formModalOverlayClass} role="dialog" aria-modal="true" aria-labelledby="delete-user-title">
            <div className={`${formModalPanelClass} max-w-sm`}>
              <FormModalHeader titleId="delete-user-title" title="Delete user?" onClose={() => setDeleteConfirmId(null)} />
              <FormModalBody>
                <p className="text-gray-600 dark:text-gray-400 text-sm">
                  {userToDelete
                    ? `Are you sure you want to delete "${userToDelete.name}" (${userToDelete.email})? This cannot be undone.`
                    : 'This user will be removed. This cannot be undone.'}
                </p>
              </FormModalBody>
              <FormModalFooter className="justify-end">
                <button type="button" onClick={() => setDeleteConfirmId(null)} className={formModalSecondaryButtonClass}>
                  Cancel
                </button>
                <button type="button" onClick={() => handleDelete(deleteConfirmId)} className={formModalDangerButtonClass}>
                  Delete
                </button>
              </FormModalFooter>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
