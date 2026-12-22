'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import {
  DEFAULT_BUSINESS_PROFILE,
  fetchBusinessProfile,
  uploadBusinessLogo,
  updateBusinessProfile,
  notifyBusinessProfileUpdated,
} from '@/lib/businessProfile'
import FieldInfoIcon from '@/components/FieldInfoIcon'

const inputClass =
  'box-border h-10 w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

const fileInputClass =
  'w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-900 dark:text-gray-100 file:mr-3 file:rounded file:border-0 file:bg-gray-100 file:px-2 file:py-1 file:text-sm dark:file:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

export default function ProfilePage() {
  const { user, isAdmin } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [businessName, setBusinessName] = useState(DEFAULT_BUSINESS_PROFILE.businessName)
  const [logoUrl, setLogoUrl] = useState(DEFAULT_BUSINESS_PROFILE.logoUrl)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [brandingSubmitting, setBrandingSubmitting] = useState(false)
  const [brandingMessage, setBrandingMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    if (!isAdmin) return
    const ac = new AbortController()
    fetchBusinessProfile(ac.signal)
      .then((p) => {
        setBusinessName(p.businessName || DEFAULT_BUSINESS_PROFILE.businessName)
        setLogoUrl(p.logoUrl || '')
      })
      .catch(() => {})
    return () => ac.abort()
  }, [isAdmin])

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage(null)
    if (newPassword.trim().length < 6) {
      setMessage({ type: 'error', text: 'New password must be at least 6 characters.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'New password and confirm password do not match.' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          currentPassword,
          newPassword: newPassword.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'Failed to change password.' })
        return
      }
      setMessage({ type: 'success', text: 'Password changed successfully.' })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch {
      setMessage({ type: 'error', text: 'Something went wrong.' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleBusinessProfileSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setBrandingMessage(null)
    const cleanName = businessName.trim()
    const cleanLogo = logoUrl.trim()
    if (!cleanName) {
      setBrandingMessage({ type: 'error', text: 'Business name is required.' })
      return
    }
    if (!cleanLogo && !logoFile) {
      setBrandingMessage({ type: 'error', text: 'Business image is required. Please upload an image.' })
      return
    }
    setBrandingSubmitting(true)
    try {
      let nextLogoUrl = cleanLogo
      if (logoFile) {
        nextLogoUrl = await uploadBusinessLogo(logoFile)
      }
      await updateBusinessProfile({ businessName: cleanName, logoUrl: nextLogoUrl })
      setLogoUrl(nextLogoUrl)
      setLogoFile(null)
      setBrandingMessage({ type: 'success', text: 'Business profile updated successfully.' })
      notifyBusinessProfileUpdated()
    } catch (error) {
      setBrandingMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not save business profile.',
      })
    } finally {
      setBrandingSubmitting(false)
    }
  }

  if (!user) {
    return (
      <div className="p-8">
        <p className="text-gray-500 dark:text-gray-400">Loading…</p>
      </div>
    )
  }

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-6">Profile</h1>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 max-w-7xl">
        <div className="xl:col-span-7 space-y-6">
          {/* User details */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow border border-gray-200 dark:border-gray-700 p-6">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-4">Your details</h2>
            <dl className="space-y-3">
              <div>
                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Name</dt>
                <dd className="text-gray-900 dark:text-gray-100 mt-0.5">{user.name}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Email</dt>
                <dd className="text-gray-900 dark:text-gray-100 mt-0.5">{user.email}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Role</dt>
                <dd className="mt-0.5">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-sm font-medium bg-primary-100 dark:bg-primary-900/40 text-primary-800 dark:text-primary-200 capitalize">
                    {user.role}
                  </span>
                </dd>
              </div>
            </dl>
          </div>

          {/* Change password */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow border border-gray-200 dark:border-gray-700 p-6">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-4">Change password</h2>
            {message && (
              <div
                className={`mb-4 p-3 rounded-md text-sm ${
                  message.type === 'success'
                    ? 'bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200'
                    : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300'
                }`}
              >
                {message.text}
              </div>
            )}
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label htmlFor="current-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Current password
                </label>
                <input
                  id="current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={inputClass}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center gap-1.5">
                  <label
                    htmlFor="new-password"
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    New password
                  </label>
                  <FieldInfoIcon ariaLabel="New password help" title="At least 6 characters">
                    At least 6 characters.
                  </FieldInfoIcon>
                </div>
                <input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={inputClass}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Confirm new password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={inputClass}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-primary-600 text-white font-medium rounded-md hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 disabled:opacity-50"
              >
                {submitting ? 'Updating…' : 'Update password'}
              </button>
            </form>
          </div>
        </div>

        {isAdmin && (
          <div className="xl:col-span-5">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow border border-gray-200 dark:border-gray-700 p-6 xl:sticky xl:top-6">
          <div className="mb-4 flex items-center gap-1.5">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100">Business profile</h2>
            <FieldInfoIcon
              ariaLabel="Business profile help"
              title="Admin only. Set the app business name and logo shown across the product."
            >
              Admin only. Set the app business name and logo shown across the product.
            </FieldInfoIcon>
          </div>
          {brandingMessage && (
            <div
              className={`mb-4 p-3 rounded-md text-sm ${
                brandingMessage.type === 'success'
                  ? 'bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200'
                  : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300'
              }`}
            >
              {brandingMessage.text}
            </div>
          )}
          <form onSubmit={handleBusinessProfileSave} className="space-y-4">
            <div>
              <label htmlFor="business-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Business Name <span className="text-red-500">*</span>
              </label>
              <input
                id="business-name"
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className={inputClass}
                placeholder="e.g. Trends WD"
                required
              />
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1.5">
                <label
                  htmlFor="business-logo"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                >
                  Business Image / Logo <span className="text-red-500">*</span>
                </label>
                <FieldInfoIcon
                  ariaLabel="Business logo help"
                  title="Upload a PNG, JPG, or WEBP file (max 2MB). No URL needed."
                >
                  Upload a PNG, JPG, or WEBP file (max 2MB). No URL needed.
                </FieldInfoIcon>
              </div>
              <input id="business-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)} className={fileInputClass} />
              {logoUrl ? (
                <div className="mt-3 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={logoUrl} alt={businessName || 'Business logo'} className="w-12 h-12 rounded border border-gray-200 dark:border-gray-600 object-cover" />
                  <span className="text-xs text-gray-500 dark:text-gray-400">Current logo</span>
                </div>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={brandingSubmitting}
              className="px-4 py-2 bg-primary-600 text-white font-medium rounded-md hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 disabled:opacity-50"
            >
              {brandingSubmitting ? 'Saving…' : 'Save business profile'}
            </button>
          </form>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
