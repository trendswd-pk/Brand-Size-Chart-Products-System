'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Baby,
  CheckCircle2,
  Clock3,
  Loader2,
  Package,
  RefreshCw,
  Shirt,
  Store,
  Warehouse,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import FieldInfoIcon from '@/components/FieldInfoIcon'
import { fetchDashboardPayload, readDashboardCache } from '@/lib/dashboardCache'
import {
  getDashboardDataRevision,
  subscribeDashboardDataRevision,
} from '@/lib/dashboardDataRevision'
import type { DashboardPayload, DashboardPosGroupCount, DashboardProductRow } from '@/lib/dashboardTypes'
import { PRODUCT_STATUS, productStatusBadgeClass } from '@/lib/productDetails'
import { SIZE_CHART_STATUS } from '@/lib/sizeCharts'
import { sizeChartListHref } from '@/lib/sizeChartListNav'
import {
  dashboardCardClass,
  dashboardLinkClass,
  dashboardMutedClass,
  dashboardPairPanelClass,
  dashboardPairRowClass,
  dashboardSectionTitleClass,
} from './dashboardStyles'

function greetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function formatCount(value: number): string {
  return value.toLocaleString('en-PK')
}

function formatWhen(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function percent(part: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((part / total) * 100)
}

function DashboardHeading({
  as: Heading = 'h2',
  title,
  info,
  infoLabel,
  titleClassName,
  className,
}: {
  as?: 'h1' | 'h2'
  title: string
  info: string
  infoLabel: string
  titleClassName: string
  className?: string
}) {
  return (
    <div className={`flex min-w-0 items-center gap-1.5 ${className ?? ''}`.trim()}>
      <Heading className={titleClassName}>{title}</Heading>
      <FieldInfoIcon ariaLabel={infoLabel} title={info}>
        {info}
      </FieldInfoIcon>
    </div>
  )
}

function ProgressBar({ value, tone }: { value: number; tone: 'primary' | 'emerald' | 'amber' | 'blue' }) {
  const fill =
    tone === 'emerald'
      ? 'bg-emerald-500'
      : tone === 'amber'
        ? 'bg-amber-500'
        : tone === 'blue'
          ? 'bg-sky-500'
          : 'bg-primary-500'
  return (
    <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
      <div className={`h-full rounded-full ${fill}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

function KpiCard({
  href,
  label,
  value,
  hint,
  icon,
}: {
  href?: string
  label: string
  value: string
  hint: string
  icon: ReactNode
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-[11px] font-semibold uppercase tracking-wide text-gray-500 sm:text-xs dark:text-gray-400">{label}</p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 sm:h-9 sm:w-9 dark:bg-primary-950/50 dark:text-primary-300">
          {icon}
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-gray-900 sm:mt-3 sm:text-3xl dark:text-white">{value}</p>
      <p className={`mt-1 break-words ${dashboardMutedClass}`}>{hint}</p>
    </>
  )
  const className = `${dashboardCardClass} block min-w-0 flex-1 basis-[9.5rem] p-3 transition hover:border-primary-300 hover:shadow-md sm:basis-[10.5rem] sm:p-4 dark:hover:border-primary-700`
  if (!href) return <div className={`${dashboardCardClass} min-w-0 flex-1 basis-[9.5rem] p-3 sm:basis-[10.5rem] sm:p-4`}>{body}</div>
  return (
    <Link href={href} className={className}>
      {body}
    </Link>
  )
}

function StatusRow({
  href,
  label,
  count,
  total,
  tone,
}: {
  href: string
  label: string
  count: number
  total: number
  tone: 'primary' | 'emerald' | 'amber' | 'blue'
}) {
  return (
    <Link href={href} className="block rounded-xl px-1 py-2 transition hover:bg-gray-50 dark:hover:bg-gray-700/50">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-gray-800 dark:text-gray-100">{label}</span>
        <span className="text-sm tabular-nums text-gray-600 dark:text-gray-300">
          {formatCount(count)} · {percent(count, total)}%
        </span>
      </div>
      <ProgressBar value={percent(count, total)} tone={tone} />
    </Link>
  )
}

function AttentionItem({
  href,
  title,
  detail,
  count,
}: {
  href: string
  title: string
  detail: string
  count: number
}) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 py-3 transition hover:border-primary-300 hover:bg-primary-50/60 dark:border-gray-700 dark:hover:border-primary-700 dark:hover:bg-gray-700/40"
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-gray-900 dark:text-white">{title}</span>
        <span className={`block truncate ${dashboardMutedClass}`}>{detail}</span>
      </span>
      <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
        {formatCount(count)}
      </span>
    </Link>
  )
}

const POS_NOT_LISTED_HREF = '/pos-stock?notListedOnAnyWebsite=1&hideZeroQuantity=1'

function posNotListedGroupHref(groupBy: 'stuff' | 'category', value: string): string {
  const params = new URLSearchParams({
    notListedOnAnyWebsite: '1',
    hideZeroQuantity: '1',
    [groupBy]: value,
  })
  return `/pos-stock?${params.toString()}`
}

function PosNotListedGroupPanel({
  byStuff,
  byCategory,
  total,
}: {
  byStuff: DashboardPosGroupCount[]
  byCategory: DashboardPosGroupCount[]
  total: number
}) {
  const [groupBy, setGroupBy] = useState<'stuff' | 'category'>('stuff')
  const rows = groupBy === 'stuff' ? byStuff : byCategory

  return (
    <section className={dashboardPairPanelClass}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <DashboardHeading
          title="POS items not on any website"
          info="Unique names with quantity available, grouped for listing."
          infoLabel="POS items not on any website help"
          titleClassName={dashboardSectionTitleClass}
        />
        <select
          id="dashboard-pos-group-by"
          aria-label="Group by"
          value={groupBy}
          onChange={(event) => setGroupBy(event.target.value === 'category' ? 'category' : 'stuff')}
          className="box-border h-9 w-[8.5rem] shrink-0 rounded-md border border-gray-300 bg-white px-2.5 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
        >
          <option value="stuff">Stuff</option>
          <option value="category">Category</option>
        </select>
      </div>
      {rows.length === 0 ? (
        <p className={dashboardMutedClass}>No POS names with quantity are waiting to be listed.</p>
      ) : (
        <div className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
          {rows.map((row) => (
            <Link
              key={`${groupBy}-${row.value}`}
              href={posNotListedGroupHref(groupBy, row.value)}
              className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 py-3 transition hover:border-primary-300 hover:bg-primary-50/60 dark:border-gray-700 dark:hover:border-primary-700 dark:hover:bg-gray-700/40"
            >
              <span className="min-w-0 truncate text-sm font-medium text-gray-900 dark:text-white">{row.label}</span>
              <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                {formatCount(row.count)} {row.count === 1 ? 'product' : 'products'}
              </span>
            </Link>
          ))}
        </div>
      )}
      {total > 0 ? (
        <p className={`mt-3 ${dashboardMutedClass}`}>
          {formatCount(total)} unique {total === 1 ? 'name' : 'names'} with quantity available.
        </p>
      ) : null}
    </section>
  )
}

function ProductLine({ row }: { row: DashboardProductRow }) {
  return (
    <Link
      href="/products-details"
      className="flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition hover:bg-gray-50 dark:hover:bg-gray-700/40"
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-gray-900 dark:text-white">{row.title}</span>
        <span className={`block truncate ${dashboardMutedClass}`}>
          {row.itemCode || 'No item code'}
          {row.category ? ` · ${row.category}` : ''}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className={productStatusBadgeClass(row.status)}>{row.status}</span>
        <span className="text-[11px] text-gray-400">{formatWhen(row.updatedAt)}</span>
      </span>
    </Link>
  )
}

export default function DashboardHome() {
  const { user, canView } = useAuth()
  const [data, setData] = useState<DashboardPayload | null>(() => readDashboardCache())
  const [loading, setLoading] = useState(() => readDashboardCache() === null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [dataRevision, setDataRevision] = useState(() => getDashboardDataRevision())

  useEffect(() => subscribeDashboardDataRevision((rev) => setDataRevision(rev)), [])

  const loadDashboard = useCallback(async () => {
    const hasCachedData = readDashboardCache() !== null
    if (hasCachedData) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const payload = await fetchDashboardPayload()
      setData(payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard, reloadKey, dataRevision])

  const greeting = greetingForHour(new Date().getHours())
  const firstName = user?.name?.trim().split(/\s+/)[0] || 'there'
  const todayLabel = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const attention = useMemo(() => {
    const items: { key: string; href: string; title: string; detail: string; count: number }[] = []
    if (data?.products) {
      if (data.products.pending > 0) {
        items.push({
          key: 'pending-products',
          href: `/products-details?status=${encodeURIComponent(PRODUCT_STATUS.pending)}`,
          title: 'Pending products',
          detail: 'Waiting to enter processing',
          count: data.products.pending,
        })
      }
      if (data.products.processing > 0) {
        items.push({
          key: 'processing-products',
          href: `/products-details?status=${encodeURIComponent(PRODUCT_STATUS.processing)}`,
          title: 'Processing products',
          detail: 'Still in the product workflow',
          count: data.products.processing,
        })
      }
      if (data.products.missingSizeChart > 0) {
        items.push({
          key: 'missing-chart',
          href: '/products-details',
          title: 'Products without a size chart',
          detail: 'Size chart is required and not linked',
          count: data.products.missingSizeChart,
        })
      }
    }
    if (data?.sizeCharts) {
      if (canView('women-size-chart') && data.sizeCharts.women.pending > 0) {
        items.push({
          key: 'women-pending',
          href: sizeChartListHref('women', SIZE_CHART_STATUS.pending),
          title: 'Women size charts not updated',
          detail: 'Charts still marked Pending',
          count: data.sizeCharts.women.pending,
        })
      }
      if (canView('kids-size-chart') && data.sizeCharts.kids.pending > 0) {
        items.push({
          key: 'kids-pending',
          href: sizeChartListHref('kids', SIZE_CHART_STATUS.pending),
          title: 'Kids size charts not updated',
          detail: 'Charts still marked Pending',
          count: data.sizeCharts.kids.pending,
        })
      }
    }
    if (data?.posStock) {
      if (data.posStock.unchecked > 0) {
        items.push({
          key: 'pos-unchecked',
          href: '/pos-stock',
          title: 'POS SKUs not checked on Shopify',
          detail: 'Verify Shopify status from POS Stock',
          count: data.posStock.unchecked,
        })
      }
      if (data.posStock.notOnShopify > 0) {
        items.push({
          key: 'pos-missing',
          href: '/pos-stock',
          title: 'POS SKUs not on Shopify',
          detail: 'Checked and missing from the matching store',
          count: data.posStock.notOnShopify,
        })
      }
      if ((data.posStock.notOnShopifyNames ?? 0) > 0) {
        items.push({
          key: 'pos-missing-names',
          href: POS_NOT_LISTED_HREF,
          title: 'POS items not on any website',
          detail: 'Unique names with quantity available and not listed',
          count: data.posStock.notOnShopifyNames ?? 0,
        })
      }
      if (data.posStock.brandMismatch > 0) {
        items.push({
          key: 'pos-brand',
          href: '/pos-stock',
          title: 'POS brand mismatches',
          detail: 'SKU found, vendor does not match Brand',
          count: data.posStock.brandMismatch,
        })
      }
    }
    if (data?.strStock?.unchecked) {
      items.push({
        key: 'str-unchecked',
        href: '/str-stock',
        title: 'STR SKUs not checked on Shopify',
        detail: 'Verify Shopify status from STR Stock',
        count: data.strStock.unchecked,
      })
    }
    return items
  }, [canView, data])

  const quickLinks = [
    canView('products-details') ? { href: '/products-details', label: 'Products Details' } : null,
    canView('women-size-chart') ? { href: '/women-size-chart', label: 'Women Size Chart' } : null,
    canView('kids-size-chart') ? { href: '/kids-size-chart', label: 'Kids Size Chart' } : null,
    canView('pos-stock') ? { href: '/pos-stock', label: 'POS Stock' } : null,
    canView('str-stock') ? { href: '/str-stock', label: 'STR Stock' } : null,
    canView('settings-shopify-stores') ? { href: '/settings/shopify-stores', label: 'Shopify Stores' } : null,
  ].filter((item): item is { href: string; label: string } => Boolean(item))

  const chartTotal = (data?.sizeCharts?.women.total ?? 0) + (data?.sizeCharts?.kids.total ?? 0)
  const chartUpdated = (data?.sizeCharts?.women.updated ?? 0) + (data?.sizeCharts?.kids.updated ?? 0)

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-primary-700 dark:text-primary-300">{todayLabel}</p>
          <DashboardHeading
            as="h1"
            title={`${greeting}, ${firstName}`}
            info="Catalog, size charts, stock, and Shopify status in one place."
            infoLabel="Dashboard help"
            titleClassName="text-3xl font-semibold tracking-tight text-gray-900 dark:text-white"
            className="mt-1"
          />
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((key) => key + 1)}
          disabled={loading || refreshing}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
        >
          {loading || refreshing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />}
          Refresh
        </button>
      </div>

      {error ? (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/60 dark:bg-red-950/30">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
          >
            Try again
          </button>
        </div>
      ) : null}

      {loading && !data ? (
        <div className="flex flex-wrap gap-3 sm:gap-4">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className={`${dashboardCardClass} h-28 min-w-0 flex-1 basis-[9.5rem] animate-pulse sm:h-32 sm:basis-[10.5rem]`} aria-hidden />
          ))}
        </div>
      ) : null}

      {data ? (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-3 sm:gap-4">
            {data.products ? (
              <KpiCard
                href="/products-details"
                label="Products"
                value={formatCount(data.products.total)}
                hint={`${formatCount(data.products.updated)} updated · ${formatCount(data.products.pending + data.products.processing)} open`}
                icon={<Package className="h-4 w-4" aria-hidden />}
              />
            ) : null}
            {data.sizeCharts ? (
              <KpiCard
                href={canView('women-size-chart') ? '/women-size-chart' : '/kids-size-chart'}
                label="Size charts"
                value={formatCount(chartTotal)}
                hint={`${formatCount(chartUpdated)} of ${formatCount(chartTotal)} updated`}
                icon={<Shirt className="h-4 w-4" aria-hidden />}
              />
            ) : null}
            {data.posStock ? (
              <KpiCard
                href="/pos-stock"
                label="POS stock"
                value={formatCount(data.posStock.skuCount)}
                hint={`${formatCount(data.posStock.totalQuantity)} units on hand`}
                icon={<Warehouse className="h-4 w-4" aria-hidden />}
              />
            ) : null}
            {data.strStock ? (
              <KpiCard
                href="/str-stock"
                label="STR stock"
                value={formatCount(data.strStock.skuCount)}
                hint={`${formatCount(data.strStock.totalReceived)} units received`}
                icon={<Warehouse className="h-4 w-4" aria-hidden />}
              />
            ) : null}
            {data.shopify ? (
              <KpiCard
                href={canView('settings-shopify-stores') ? '/settings/shopify-stores' : undefined}
                label="Shopify stores"
                value={formatCount(data.shopify.stores.length)}
                hint={data.shopify.stores.length === 1 ? 'Connected store' : 'Connected stores'}
                icon={<Store className="h-4 w-4" aria-hidden />}
              />
            ) : null}
          </div>

          <div className={dashboardPairRowClass}>
            {data.products ? (
              <section className={dashboardPairPanelClass}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <DashboardHeading
                    title="Product workflow"
                    info={`${formatCount(data.products.women)} Women · ${formatCount(data.products.kids)} Kids`}
                    infoLabel="Product workflow help"
                    titleClassName={dashboardSectionTitleClass}
                  />
                  <Link href="/products-details" className={dashboardLinkClass}>
                    Open list
                  </Link>
                </div>
                <div className="space-y-1">
                  <StatusRow
                    href={`/products-details?status=${encodeURIComponent(PRODUCT_STATUS.pending)}`}
                    label="Pending"
                    count={data.products.pending}
                    total={data.products.total}
                    tone="amber"
                  />
                  <StatusRow
                    href={`/products-details?status=${encodeURIComponent(PRODUCT_STATUS.processing)}`}
                    label="Processing"
                    count={data.products.processing}
                    total={data.products.total}
                    tone="blue"
                  />
                  <StatusRow
                    href={`/products-details?status=${encodeURIComponent(PRODUCT_STATUS.updated)}`}
                    label="Updated"
                    count={data.products.updated}
                    total={data.products.total}
                    tone="emerald"
                  />
                </div>
              </section>
            ) : null}

            {data.sizeCharts ? (
              <section className={dashboardPairPanelClass}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <DashboardHeading
                    title="Size chart readiness"
                    info="Updated charts are ready for Shopify."
                    infoLabel="Size chart readiness help"
                    titleClassName={dashboardSectionTitleClass}
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {canView('women-size-chart') ? (
                    <Link
                      href="/women-size-chart"
                      className="rounded-xl border border-gray-200 p-4 transition hover:border-primary-300 dark:border-gray-700 dark:hover:border-primary-700"
                    >
                      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-100">
                        <Shirt className="h-4 w-4 text-primary-600 dark:text-primary-300" aria-hidden />
                        Women
                      </div>
                      <p className="text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">
                        {percent(data.sizeCharts.women.updated, data.sizeCharts.women.total)}%
                      </p>
                      <p className={`mt-1 ${dashboardMutedClass}`}>
                        {formatCount(data.sizeCharts.women.updated)} updated · {formatCount(data.sizeCharts.women.pending)} pending
                      </p>
                      <div className="mt-3">
                        <ProgressBar value={percent(data.sizeCharts.women.updated, data.sizeCharts.women.total)} tone="emerald" />
                      </div>
                    </Link>
                  ) : null}
                  {canView('kids-size-chart') ? (
                    <Link
                      href="/kids-size-chart"
                      className="rounded-xl border border-gray-200 p-4 transition hover:border-primary-300 dark:border-gray-700 dark:hover:border-primary-700"
                    >
                      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-100">
                        <Baby className="h-4 w-4 text-primary-600 dark:text-primary-300" aria-hidden />
                        Kids
                      </div>
                      <p className="text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">
                        {percent(data.sizeCharts.kids.updated, data.sizeCharts.kids.total)}%
                      </p>
                      <p className={`mt-1 ${dashboardMutedClass}`}>
                        {formatCount(data.sizeCharts.kids.updated)} updated · {formatCount(data.sizeCharts.kids.pending)} pending
                      </p>
                      <div className="mt-3">
                        <ProgressBar value={percent(data.sizeCharts.kids.updated, data.sizeCharts.kids.total)} tone="emerald" />
                      </div>
                    </Link>
                  ) : null}
                </div>
              </section>
            ) : null}
          </div>

          <div className={dashboardPairRowClass}>
            <section className={dashboardPairPanelClass}>
              <div className="mb-4 flex items-center justify-between gap-3">
                <DashboardHeading
                  title="Needs attention"
                  info="Open work across products, charts, and stock."
                  infoLabel="Needs attention help"
                  titleClassName={dashboardSectionTitleClass}
                />
                {attention.length === 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                    Clear
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden />
                    {attention.length}
                  </span>
                )}
              </div>
              {attention.length === 0 ? (
                <p className={dashboardMutedClass}>No open items in the sections you can view.</p>
              ) : (
                <div className="space-y-2">
                  {attention.map((item) => (
                    <AttentionItem
                      key={item.key}
                      href={item.href}
                      title={item.title}
                      detail={item.detail}
                      count={item.count}
                    />
                  ))}
                </div>
              )}
            </section>

            {data.posStock ? (
              <PosNotListedGroupPanel
                byStuff={data.posStock.notOnShopifyByStuff ?? []}
                byCategory={data.posStock.notOnShopifyByCategory ?? []}
                total={data.posStock.notOnShopifyNames ?? 0}
              />
            ) : data.products ? (
              <section className={dashboardPairPanelClass}>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <DashboardHeading
                    title="Recently updated products"
                    info="Latest catalog changes."
                    infoLabel="Recently updated products help"
                    titleClassName={dashboardSectionTitleClass}
                  />
                  <Link href="/products-details" className={dashboardLinkClass}>
                    View all
                  </Link>
                </div>
                {data.products.recent.length === 0 ? (
                  <p className={dashboardMutedClass}>No products yet.</p>
                ) : (
                  <div className="divide-y divide-gray-100 dark:divide-gray-700">
                    {data.products.recent.map((row) => (
                      <ProductLine key={row.id} row={row} />
                    ))}
                  </div>
                )}
              </section>
            ) : null}
          </div>

          <div className={dashboardPairRowClass}>
            {data.posStock ? (
              <section className={dashboardPairPanelClass}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <DashboardHeading
                    title="POS stock by brand"
                    info={`${formatCount(data.posStock.onShopify)} on Shopify · ${formatCount(data.posStock.zeroQuantity)} zero quantity`}
                    infoLabel="POS stock by brand help"
                    titleClassName={dashboardSectionTitleClass}
                  />
                  <Link href="/pos-stock" className={dashboardLinkClass}>
                    Open POS
                  </Link>
                </div>
                {data.posStock.brands.length === 0 ? (
                  <p className={dashboardMutedClass}>No POS stock rows yet.</p>
                ) : (
                  <div className="space-y-3">
                    {data.posStock.brands.slice(0, 6).map((brand) => (
                      <div key={brand.brand}>
                        <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                          <span className="font-medium text-gray-800 dark:text-gray-100">{brand.brand}</span>
                          <span className="tabular-nums text-gray-500 dark:text-gray-400">
                            {formatCount(brand.skuCount)} SKUs · {formatCount(brand.quantity)} qty
                          </span>
                        </div>
                        <ProgressBar
                          value={percent(brand.skuCount, data.posStock?.skuCount ?? 0)}
                          tone="primary"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {data.shopify ? (
              <section className={dashboardPairPanelClass}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <DashboardHeading
                    title="Shopify stores"
                    info="Brand-matched stores used for create, verify, and push."
                    infoLabel="Shopify stores help"
                    titleClassName={dashboardSectionTitleClass}
                  />
                  {canView('settings-shopify-stores') ? (
                    <Link href="/settings/shopify-stores" className={dashboardLinkClass}>
                      Manage
                    </Link>
                  ) : null}
                </div>
                {data.shopify.stores.length === 0 ? (
                  <p className={dashboardMutedClass}>No Shopify store is connected yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.shopify.stores.map((store) => (
                      <div
                        key={store.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 py-3 dark:border-gray-700"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-gray-900 dark:text-white">{store.name}</span>
                          <span className={`block truncate ${dashboardMutedClass}`}>{store.domain}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          {store.isDefault ? (
                            <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[11px] font-semibold text-primary-800 dark:bg-primary-900/40 dark:text-primary-200">
                              Default
                            </span>
                          ) : null}
                          <span className="mt-1 block text-[11px] text-gray-400">
                            {store.lastVerifiedAt ? `Verified ${formatWhen(store.lastVerifiedAt)}` : 'Not verified'}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : data.strStock ? (
              <section className={dashboardPairPanelClass}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <DashboardHeading
                    title="STR stock"
                    info="Received units waiting for Shopify checks."
                    infoLabel="STR stock help"
                    titleClassName={dashboardSectionTitleClass}
                  />
                  <Link href="/str-stock" className={dashboardLinkClass}>
                    Open STR
                  </Link>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <p className={dashboardMutedClass}>SKUs</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">{formatCount(data.strStock.skuCount)}</p>
                  </div>
                  <div>
                    <p className={dashboardMutedClass}>On Shopify</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">{formatCount(data.strStock.onShopify)}</p>
                  </div>
                  <div>
                    <p className={dashboardMutedClass}>Unchecked</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">{formatCount(data.strStock.unchecked)}</p>
                  </div>
                </div>
              </section>
            ) : null}
          </div>

          {data.sizeCharts && data.sizeCharts.pending.length > 0 ? (
            <section className={`${dashboardCardClass} p-5`}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <DashboardHeading
                  title="Pending size charts"
                  info="Charts that still need an update."
                  infoLabel="Pending size charts help"
                  titleClassName={dashboardSectionTitleClass}
                />
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {data.sizeCharts.pending.map((chart) => (
                  <Link
                    key={chart.id}
                    href={chart.category === 'kids' ? '/kids-size-chart?status=Pending' : '/women-size-chart?status=Pending'}
                    className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 py-3 transition hover:border-primary-300 dark:border-gray-700 dark:hover:border-primary-700"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-gray-900 dark:text-white">
                        {chart.articleCode || 'Untitled chart'}
                      </span>
                      <span className={`block truncate ${dashboardMutedClass}`}>
                        {chart.category === 'kids' ? 'Kids' : 'Women'}
                        {chart.brand ? ` · ${chart.brand}` : ''}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {quickLinks.length > 0 ? (
            <section className={`${dashboardCardClass} p-5`}>
              <h2 className={dashboardSectionTitleClass}>Quick links</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {quickLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:border-primary-300 hover:bg-primary-50 hover:text-primary-800 dark:border-gray-600 dark:bg-gray-900/40 dark:text-gray-200 dark:hover:border-primary-700 dark:hover:bg-gray-700"
                  >
                    {item.label}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {data.generatedAt ? (
            <p className="text-xs text-gray-400">Updated {formatWhen(data.generatedAt)}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
