'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Baby, CheckCircle, Clock, Loader2, Shirt, SlidersHorizontal } from 'lucide-react'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalHeader,
  FormModalBody,
  FormModalFooter,
  formModalPrimaryButtonClass,
} from '@/components/FormModal'
import {
  getDashboardDataRevision,
  subscribeDashboardDataRevision,
} from '@/lib/dashboardDataRevision'
import {
  fetchDashboardSizeChartStats,
  type DashboardSizeChartStats,
} from '@/lib/dashboardSizeChartStats'
import { SIZE_CHART_STATUS } from '@/lib/sizeCharts'
import { dashboardSizeChartCardHref } from '@/lib/sizeChartListNav'
import { fetchDashboardProductStats, type DashboardProductStats } from '@/lib/dashboardProductStats'
import { PRODUCT_STATUS, type ProductStatus } from '@/lib/productDetails'
import { dashboardSelectClass, dashboardStatCardClass } from './dashboardStyles'

const DASHBOARD_CACHE_TTL_MS = 5 * 60 * 1000

type DashboardStatusFilter = 'all' | 'updated' | 'pending'

const STATUS_FILTER_OPTIONS: { value: DashboardStatusFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'updated', label: 'Updated' },
  { value: 'pending', label: 'Not Updated' },
]

type DashboardCacheEntry = {
  data: DashboardSizeChartStats
  at: number
  revision: number
}

const statsCache = new Map<string, DashboardCacheEntry>()

function isCacheValid(entry: DashboardCacheEntry | undefined, revision: number): entry is DashboardCacheEntry {
  if (!entry) return false
  if (entry.revision !== revision) return false
  return Date.now() - entry.at <= DASHBOARD_CACHE_TTL_MS
}

type ProductDashboardCacheEntry = {
  data: DashboardProductStats
  at: number
  revision: number
}

const productStatsCache = new Map<string, ProductDashboardCacheEntry>()

function isProductCacheValid(
  entry: ProductDashboardCacheEntry | undefined,
  revision: number
): entry is ProductDashboardCacheEntry {
  if (!entry) return false
  if (entry.revision !== revision) return false
  return Date.now() - entry.at <= DASHBOARD_CACHE_TTL_MS
}

function fmtErr(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

type StatCardDef = {
  key: string
  title: string
  subtitle: string
  count: number
  href: string
  icon: typeof Shirt
  iconWrapClass: string
  cardClass?: string
}

export default function DashboardHome() {
  const [selectedStatus, setSelectedStatus] = useState<DashboardStatusFilter>('all')
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const [stats, setStats] = useState<DashboardSizeChartStats | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [productStats, setProductStats] = useState<DashboardProductStats | undefined>(undefined)
  const [productLoading, setProductLoading] = useState(true)
  const [productError, setProductError] = useState<string | null>(null)

  const [reloadKey, setReloadKey] = useState(0)
  const [dataRevision, setDataRevision] = useState(() => getDashboardDataRevision())

  useEffect(() => subscribeDashboardDataRevision((rev) => setDataRevision(rev)), [])

  useEffect(() => {
    if (!mobileFiltersOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileFiltersOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [mobileFiltersOpen])

  useEffect(() => {
    const cacheKey = 'size-chart-stats'
    const cached = statsCache.get(cacheKey)
    if (isCacheValid(cached, dataRevision)) {
      setError(null)
      setStats(cached.data)
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    fetchDashboardSizeChartStats()
      .then((data) => {
        if (cancelled) return
        setStats(data)
        statsCache.set(cacheKey, { data, at: Date.now(), revision: dataRevision })
        setLoading(false)
      })
      .catch((e) => {
        if (cancelled) return
        setError(fmtErr(e))
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey, dataRevision])

  useEffect(() => {
    const cacheKey = 'products-stats'
    const cached = productStatsCache.get(cacheKey)
    if (isProductCacheValid(cached, dataRevision)) {
      setProductError(null)
      setProductStats(cached.data)
      setProductLoading(false)
      return
    }

    let cancelled = false
    setProductLoading(true)
    setProductError(null)
    fetchDashboardProductStats()
      .then((data) => {
        if (cancelled) return
        setProductStats(data)
        productStatsCache.set(cacheKey, { data, at: Date.now(), revision: dataRevision })
        setProductLoading(false)
      })
      .catch((e) => {
        if (cancelled) return
        setProductError(fmtErr(e))
        setProductLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey, dataRevision])

  const reloadStats = useCallback(() => {
    statsCache.clear()
    productStatsCache.clear()
    setReloadKey((k) => k + 1)
  }, [])

  const statCards = useMemo((): StatCardDef[] => {
    const women = stats?.women ?? { updated: 0, pending: 0, total: 0 }
    const kids = stats?.kids ?? { updated: 0, pending: 0, total: 0 }

    const all: StatCardDef[] = [
      {
        key: 'women-updated',
        title: 'Women · Updated',
        subtitle: SIZE_CHART_STATUS.updated,
        count: women.updated,
        href: dashboardSizeChartCardHref('women-updated'),
        icon: Shirt,
        iconWrapClass: 'bg-emerald-900/40 text-emerald-400',
      },
      {
        key: 'women-pending',
        title: 'Women · Not Updated',
        subtitle: SIZE_CHART_STATUS.pending,
        count: women.pending,
        href: dashboardSizeChartCardHref('women-pending'),
        icon: Shirt,
        iconWrapClass: 'bg-amber-900/40 text-amber-400',
        cardClass: 'border-amber-900/35 ring-1 ring-amber-900/20',
      },
      {
        key: 'kids-updated',
        title: 'Kids · Updated',
        subtitle: SIZE_CHART_STATUS.updated,
        count: kids.updated,
        href: dashboardSizeChartCardHref('kids-updated'),
        icon: Baby,
        iconWrapClass: 'bg-emerald-900/40 text-emerald-400',
      },
      {
        key: 'kids-pending',
        title: 'Kids · Not Updated',
        subtitle: SIZE_CHART_STATUS.pending,
        count: kids.pending,
        href: dashboardSizeChartCardHref('kids-pending'),
        icon: Baby,
        iconWrapClass: 'bg-amber-900/40 text-amber-400',
        cardClass: 'border-amber-900/35 ring-1 ring-amber-900/20',
      },
    ]

    if (selectedStatus === 'updated') {
      return all.filter((c) => c.key.endsWith('-updated'))
    }
    if (selectedStatus === 'pending') {
      return all.filter((c) => c.key.endsWith('-pending'))
    }
    return all
  }, [stats, selectedStatus])

  const filterControls = (
    <label className="flex flex-col gap-1 text-xs font-medium text-gray-600 dark:text-gray-300 lg:flex-row lg:items-center lg:gap-2">
      <span className="whitespace-nowrap">Status</span>
      <select
        className={`${dashboardSelectClass} w-full lg:w-auto lg:min-w-[180px]`}
        value={selectedStatus}
        onChange={(e) => setSelectedStatus(e.target.value as DashboardStatusFilter)}
        aria-label="Status"
      >
        {STATUS_FILTER_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )

  const showSkeleton = loading && stats === undefined

  const productCards = useMemo(() => {
    const total = productStats?.total ?? 0
    const pending = productStats?.pending ?? 0
    const processing = productStats?.processing ?? 0
    const updated = productStats?.updated ?? 0

    const cards = [
      {
        key: 'products-total',
        title: 'Total Products',
        subtitle: 'All',
        count: total,
        href: '/products-details',
        icon: SlidersHorizontal,
        iconWrapClass: 'bg-primary-900/40 text-primary-300',
        badgeClass: 'border-primary-400/50 bg-primary-950/40 text-primary-200',
      },
      {
        key: 'products-pending',
        title: 'Pending Products',
        subtitle: PRODUCT_STATUS.pending,
        count: pending,
        href: `/products-details?status=${encodeURIComponent(PRODUCT_STATUS.pending)}`,
        icon: Clock,
        iconWrapClass: 'bg-amber-900/40 text-amber-400',
        badgeClass: 'border-amber-800/50 bg-amber-950/40 text-amber-300',
      },
      {
        key: 'products-processing',
        title: 'Processing Products',
        subtitle: PRODUCT_STATUS.processing,
        count: processing,
        href: `/products-details?status=${encodeURIComponent(PRODUCT_STATUS.processing)}`,
        icon: Loader2,
        iconWrapClass: 'bg-blue-900/40 text-blue-400',
        badgeClass: 'border-blue-800/50 bg-blue-950/40 text-blue-300',
      },
      {
        key: 'products-updated',
        title: 'Updated Products',
        subtitle: PRODUCT_STATUS.updated,
        count: updated,
        href: `/products-details?status=${encodeURIComponent(PRODUCT_STATUS.updated)}`,
        icon: CheckCircle,
        iconWrapClass: 'bg-emerald-900/40 text-emerald-400',
        badgeClass: 'border-emerald-800/50 bg-emerald-950/40 text-emerald-300',
      },
    ] as const

    return cards
  }, [productStats])

  const showProductSkeleton = productLoading && productStats === undefined

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-4 flex flex-col gap-4 lg:mb-8 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex min-h-[2.25rem] shrink-0 items-center justify-between gap-3 lg:justify-start">
          <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100">Dashboard</h1>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="rounded-md border border-gray-300 p-2 text-gray-600 transition-colors hover:bg-primary-50 hover:text-primary-600 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700 lg:hidden"
            aria-haspopup="dialog"
            aria-label="Open status filter"
          >
            <SlidersHorizontal className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="hidden lg:flex lg:flex-row lg:flex-wrap lg:items-center lg:gap-4">
          {filterControls}
        </div>
      </div>

      {mobileFiltersOpen ? (
        <div
          className={`${formModalOverlayClass} lg:hidden`}
          onClick={() => setMobileFiltersOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="dashboard-status-filter-title"
        >
          <div className={`${formModalPanelClass} max-w-md`} onClick={(e) => e.stopPropagation()}>
            <FormModalHeader
              title="Status"
              titleId="dashboard-status-filter-title"
              onClose={() => setMobileFiltersOpen(false)}
              closeAriaLabel="Close status filter"
            />
            <FormModalBody className="flex flex-col gap-4">{filterControls}</FormModalBody>
            <FormModalFooter>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className={`${formModalPrimaryButtonClass} w-full text-sm`}
              >
                Done
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}

      {showProductSkeleton ? (
        <div className="relative grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-gray-900/50 backdrop-blur-[1px]"
            aria-hidden
          >
            <Loader2 className="h-8 w-8 animate-spin text-primary-500" />
          </div>
          {Array.from({ length: 4 }, (_, i) => (
            <div
              key={i}
              className="animate-pulse rounded-xl border border-gray-700/80 bg-gray-800/60 p-6"
              aria-hidden
            >
              <div className="mb-4 flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-gray-700" />
                <div className="h-4 flex-1 rounded bg-gray-700" />
              </div>
              <div className="mb-2 h-9 w-16 rounded bg-gray-700" />
              <div className="h-3 w-24 rounded bg-gray-700/70" />
            </div>
          ))}
        </div>
      ) : productError ? (
        <div className="flex flex-col gap-3 rounded-lg border border-red-900/50 bg-red-950/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-red-300">{productError}</p>
          <button
            type="button"
            onClick={reloadStats}
            className="shrink-0 rounded-md border border-red-700/60 bg-red-900/40 px-3 py-1.5 text-sm font-medium text-red-100 transition hover:bg-red-900/60"
          >
            Reload Data
          </button>
        </div>
      ) : (
        <div className="relative grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {productCards.map((card) => {
            const Icon = card.icon
            const viewText = card.subtitle === 'All' ? 'all products' : `${card.subtitle} products`
            return (
              <Link
                key={card.key}
                href={card.href}
                className={[dashboardStatCardClass, 'block no-underline'].filter(Boolean).join(' ')}
              >
                <div className="mb-4 flex items-start justify-between gap-2">
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${card.iconWrapClass}`}>
                    <Icon className="h-6 w-6" aria-hidden />
                  </div>
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${card.badgeClass}`}>
                    <Icon className="h-3 w-3 shrink-0 opacity-90" aria-hidden />
                    {card.subtitle}
                  </span>
                </div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{card.title}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white sm:text-3xl">
                  {card.count.toLocaleString('en-PK')}
                </p>
                <p className="mt-1 text-sm text-gray-400">{card.count === 1 ? 'product' : 'products'}</p>
                <span className="mt-3 inline-flex text-xs font-medium text-primary-400">View {viewText} →</span>
              </Link>
            )
          })}
        </div>
      )}

      <div className="mt-6">
        {showSkeleton ? (
        <div
          className={`relative grid grid-cols-1 gap-4 sm:grid-cols-2 ${
            statCards.length > 2 ? 'xl:grid-cols-4' : 'xl:grid-cols-2'
          }`}
        >
          <div
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-gray-900/50 backdrop-blur-[1px]"
            aria-hidden
          >
            <Loader2 className="h-8 w-8 animate-spin text-primary-500" />
          </div>
          {Array.from({ length: statCards.length || 4 }, (_, i) => (
            <div
              key={i}
              className="animate-pulse rounded-xl border border-gray-700/80 bg-gray-800/60 p-6"
              aria-hidden
            >
              <div className="mb-4 flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-gray-700" />
                <div className="h-4 flex-1 rounded bg-gray-700" />
              </div>
              <div className="mb-2 h-9 w-16 rounded bg-gray-700" />
              <div className="h-3 w-24 rounded bg-gray-700/70" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col gap-3 rounded-lg border border-red-900/50 bg-red-950/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-red-300">{error}</p>
          <button
            type="button"
            onClick={reloadStats}
            className="shrink-0 rounded-md border border-red-700/60 bg-red-900/40 px-3 py-1.5 text-sm font-medium text-red-100 transition hover:bg-red-900/60"
          >
            Reload Data
          </button>
        </div>
      ) : (
        <div
          className={`relative grid grid-cols-1 gap-4 sm:grid-cols-2 ${
            statCards.length > 2 ? 'xl:grid-cols-4' : 'xl:grid-cols-2'
          }`}
        >
          {loading ? (
            <div
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-gray-900/35"
              aria-hidden
            >
              <Loader2 className="h-7 w-7 animate-spin text-primary-500 opacity-90" />
            </div>
          ) : null}
          {statCards.map((card) => {
            const Icon = card.icon
            const StatusIcon = card.key.endsWith('-updated') ? CheckCircle : Clock
            return (
              <Link
                key={card.key}
                href={card.href}
                className={[dashboardStatCardClass, card.cardClass, 'block no-underline'].filter(Boolean).join(' ')}
              >
                <div className="mb-4 flex items-start justify-between gap-2">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${card.iconWrapClass}`}
                  >
                    <Icon className="h-6 w-6" aria-hidden />
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      card.key.endsWith('-updated')
                        ? 'border-emerald-800/50 bg-emerald-950/40 text-emerald-300'
                        : 'border-amber-800/50 bg-amber-950/40 text-amber-300'
                    }`}
                  >
                    <StatusIcon className="h-3 w-3 shrink-0 opacity-90" aria-hidden />
                    {card.subtitle}
                  </span>
                </div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{card.title}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white sm:text-3xl">
                  {card.count.toLocaleString('en-PK')}
                </p>
                <p className="mt-1 text-sm text-gray-400">
                  {card.count === 1 ? 'size chart' : 'size charts'}
                </p>
                <span className="mt-3 inline-flex text-xs font-medium text-primary-400">
                  View {card.title.split(' · ')[0]} charts →
                </span>
              </Link>
            )
          })}
        </div>
        )}
      </div>
    </div>
  )
}
