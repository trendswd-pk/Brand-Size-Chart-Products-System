'use client'

import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Loader2, Plus, RefreshCw, Star, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import FieldInfoIcon from '@/components/FieldInfoIcon'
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
import type { ShopifyStoreRow } from '@/lib/shopifyStores'

const PAGE_KEY = 'settings-shopify-stores'

const inputClass =
  'box-border h-10 w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

function formatWhen(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString()
}

export default function ShopifyStoresSettingsPage() {
  const { canView, canEdit, canDelete, loading: authLoading } = useAuth()
  const allowView = canView(PAGE_KEY)
  const allowEdit = canEdit(PAGE_KEY)
  const allowDelete = canDelete(PAGE_KEY)

  const [stores, setStores] = useState<ShopifyStoreRow[]>([])
  const [brandsLoading, setBrandsLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [domain, setDomain] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [disconnectTarget, setDisconnectTarget] = useState<ShopifyStoreRow | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formError, setFormError] = useState('')

  const loadStores = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/shopify/stores', { cache: 'no-store' })
      const payload = (await res.json().catch(() => ({}))) as { stores?: ShopifyStoreRow[]; error?: string }
      if (!res.ok) throw new Error(payload.error || 'Could not load connected stores.')
      setStores(payload.stores ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load connected stores.')
      setLoading(false)
      return
    }
    setLoading(false)

    setBrandsLoading(true)
    try {
      const res = await fetch('/api/shopify/stores?posBrands=1', { cache: 'no-store' })
      const payload = (await res.json().catch(() => ({}))) as { stores?: ShopifyStoreRow[]; error?: string }
      if (!res.ok) throw new Error(payload.error || 'Could not load POS Brand matches.')
      setStores(payload.stores ?? [])
    } catch {
      // Keep the connected stores list visible even if Brand matching is slow or unavailable.
    } finally {
      setBrandsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (authLoading || !allowView) return
    void loadStores()
  }, [authLoading, allowView, loadStores])

  const openConnectForm = () => {
    if (!allowEdit) return
    setDomain('')
    setFormError('')
    setFormOpen(true)
  }

  const closeConnectForm = () => {
    if (connecting) return
    setFormOpen(false)
    setFormError('')
    setDomain('')
  }

  const connectStore = async () => {
    if (!allowEdit || connecting) return
    setConnecting(true)
    setFormError('')
    setNotice('')
    try {
      const res = await fetch('/api/shopify/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain }),
      })
      const payload = (await res.json().catch(() => ({}))) as { store?: ShopifyStoreRow; error?: string }
      if (!res.ok) throw new Error(payload.error || 'Could not connect store.')
      setDomain('')
      setFormOpen(false)
      setNotice(`${payload.store?.shop_name || payload.store?.domain || 'Store'} is connected.`)
      await loadStores()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not connect store.')
    } finally {
      setConnecting(false)
    }
  }

  const patchStore = async (id: string, body: Record<string, unknown>, success: string) => {
    if (!allowEdit) return
    setBusyId(id)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/shopify/stores', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...body }),
      })
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(payload.error || 'Could not update store.')
      setNotice(success)
      await loadStores()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update store.')
    } finally {
      setBusyId(null)
    }
  }

  const confirmDisconnect = async () => {
    if (!allowDelete || !disconnectTarget) return
    setBusyId(disconnectTarget.id)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/shopify/stores?id=${encodeURIComponent(disconnectTarget.id)}`, {
        method: 'DELETE',
      })
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(payload.error || 'Could not disconnect store.')
      setNotice(`${disconnectTarget.shop_name || disconnectTarget.domain} disconnected.`)
      setDisconnectTarget(null)
      await loadStores()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disconnect store.')
    } finally {
      setBusyId(null)
    }
  }

  if (authLoading) {
    return (
      <div className="p-4 lg:p-8">
        <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Loading…
        </div>
      </div>
    )
  }

  if (!allowView) {
    return (
      <div className="p-4 lg:p-8">
        <p className="text-sm text-gray-600 dark:text-gray-300">You do not have access to Shopify Stores.</p>
      </div>
    )
  }

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white lg:text-3xl">Shopify Stores</h1>
          <FieldInfoIcon
            ariaLabel="Shopify Stores page help"
            title="Paste a store domain to connect it. The same Shopify app already configured on the server must be installed on that store."
          >
            Paste a <strong>myshopify.com</strong> domain to connect it. The same Shopify app already set on the server
            must be installed on that store. You can connect more than one store. POS Stock Shopify actions use each
            item&apos;s Brand to pick the matching store. The Default label is a convenience for other Shopify pickers.
          </FieldInfoIcon>
        </div>
        {allowEdit ? (
          <button
            type="button"
            onClick={openConnectForm}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary-600 px-2.5 py-1.5 text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 sm:px-3 sm:py-2"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Connect
          </button>
        ) : null}
      </div>

      {error ? (
        <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="mb-4 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {notice}
        </div>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-3 py-3 dark:border-gray-700 sm:px-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white sm:text-lg">Connected stores</h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
              {stores.length} store{stores.length === 1 ? '' : 's'} connected
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadStores()}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 px-2.5 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 px-4 py-8 text-sm text-gray-500 dark:text-gray-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Loading stores…
          </div>
        ) : stores.length === 0 ? (
          <p className="px-4 py-8 text-sm text-gray-500 dark:text-gray-400">
            No stores connected yet. Use Connect to add the first store.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-900/40">
                <tr>
                  {['Store', 'Domain', 'POS Brand', 'Last verified', 'Actions'].map((label) => (
                    <th
                      key={label}
                      className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400 sm:px-4"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {stores.map((store) => {
                  const busy = busyId === store.id
                  return (
                    <tr key={store.id}>
                      <td className="px-3 py-2.5 text-sm text-gray-900 dark:text-gray-100 sm:px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{store.shop_name || store.domain}</span>
                          {store.is_default ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700 dark:bg-primary-950/40 dark:text-primary-300">
                              <CheckCircle2 className="h-3 w-3" aria-hidden />
                              Default
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-sm text-gray-600 dark:text-gray-300 sm:px-4">{store.domain}</td>
                      <td className="px-3 py-2.5 text-sm text-gray-600 dark:text-gray-300 sm:px-4">
                        {brandsLoading && !store.matchedBrands
                          ? '…'
                          : store.matchedBrands && store.matchedBrands.length > 0
                            ? store.matchedBrands.join(', ')
                            : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-sm text-gray-600 dark:text-gray-300 sm:px-4">
                        {formatWhen(store.last_verified_at)}
                      </td>
                      <td className="px-3 py-2.5 sm:px-4">
                        <div className="flex flex-wrap items-center gap-2">
                          {allowEdit ? (
                            <>
                              <button
                                type="button"
                                disabled={busy || store.is_default}
                                onClick={() => void patchStore(store.id, { isDefault: true }, `${store.shop_name || store.domain} is now the default store.`)}
                                className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                              >
                                <Star className="h-3.5 w-3.5" aria-hidden />
                                Set default
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void patchStore(store.id, { reverify: true }, `${store.shop_name || store.domain} re-checked.`)}
                                className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                              >
                                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden />}
                                Re-check
                              </button>
                            </>
                          ) : null}
                          {allowDelete ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setDisconnectTarget(store)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-300 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden />
                              Disconnect
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {formOpen ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true" aria-labelledby="connect-shopify-store-title">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Connect store"
              titleId="connect-shopify-store-title"
              subtitle="Paste the store domain. The same server app must already be installed on that store."
              onClose={closeConnectForm}
              closeDisabled={connecting}
            />
            <FormModalBody>
              {formError ? (
                <p className="mb-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                  {formError}
                </p>
              ) : null}
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Store domain</span>
                <input
                  className={inputClass}
                  value={domain}
                  onChange={(event) => setDomain(event.target.value)}
                  placeholder="your-store.myshopify.com"
                  autoComplete="off"
                  autoFocus
                  disabled={connecting}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void connectStore()
                    }
                  }}
                />
              </label>
            </FormModalBody>
            <FormModalFooter>
              <button
                type="button"
                disabled={connecting}
                onClick={closeConnectForm}
                className={formModalSecondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={connecting || !domain.trim()}
                onClick={() => void connectStore()}
                className={formModalPrimaryButtonClass}
              >
                {connecting ? 'Checking app…' : 'Save'}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}

      {disconnectTarget ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Disconnect store?"
              subtitle={disconnectTarget.shop_name || disconnectTarget.domain}
              onClose={() => (busyId ? undefined : setDisconnectTarget(null))}
              closeDisabled={!!busyId}
            />
            <FormModalBody>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Remove <strong className="text-gray-900 dark:text-white">{disconnectTarget.domain}</strong> from connected
                stores. Shopify verify and push will stop using this store until it is connected again.
              </p>
            </FormModalBody>
            <FormModalFooter>
              <button
                type="button"
                disabled={!!busyId}
                onClick={() => setDisconnectTarget(null)}
                className={formModalSecondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!!busyId}
                onClick={() => void confirmDisconnect()}
                className={formModalDangerButtonClass}
              >
                {busyId ? 'Disconnecting…' : 'Disconnect'}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}
    </div>
  )
}
