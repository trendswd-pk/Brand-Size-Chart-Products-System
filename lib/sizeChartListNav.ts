import {
  SIZE_CHART_CATEGORY,
  SIZE_CHART_STATUS,
  type SizeChartCategory,
  type SizeChartStatus,
} from './sizeCharts'

export const SIZE_CHART_LIST_STATUS_PARAM = 'status'
export const SIZE_CHART_LIST_BRAND_PARAM = 'brand'

export type SizeChartListStatusFilter = 'all' | SizeChartStatus

const WOMEN_LIST_PATH = '/women-size-chart'
const KIDS_LIST_PATH = '/kids-size-chart'

export function sizeChartListPathForCategory(category: SizeChartCategory): string {
  return category === SIZE_CHART_CATEGORY.kids ? KIDS_LIST_PATH : WOMEN_LIST_PATH
}

export function parseSizeChartListStatusParam(raw: string | null): SizeChartListStatusFilter {
  if (!raw?.trim()) return 'all'
  const s = raw.trim()
  if (s === SIZE_CHART_STATUS.updated || s.toLowerCase() === 'updated') return SIZE_CHART_STATUS.updated
  if (s === SIZE_CHART_STATUS.pending || s.toLowerCase() === 'pending') return SIZE_CHART_STATUS.pending
  return 'all'
}

export function sizeChartListHref(
  category: SizeChartCategory,
  status?: SizeChartStatus | null
): string {
  const base = sizeChartListPathForCategory(category)
  if (!status) return base
  const params = new URLSearchParams()
  params.set(SIZE_CHART_LIST_STATUS_PARAM, status)
  return `${base}?${params.toString()}`
}

export function dashboardSizeChartCardHref(cardKey: string): string {
  switch (cardKey) {
    case 'women-updated':
      return sizeChartListHref(SIZE_CHART_CATEGORY.women, SIZE_CHART_STATUS.updated)
    case 'women-pending':
      return sizeChartListHref(SIZE_CHART_CATEGORY.women, SIZE_CHART_STATUS.pending)
    case 'kids-updated':
      return sizeChartListHref(SIZE_CHART_CATEGORY.kids, SIZE_CHART_STATUS.updated)
    case 'kids-pending':
      return sizeChartListHref(SIZE_CHART_CATEGORY.kids, SIZE_CHART_STATUS.pending)
    default:
      return '/'
  }
}
