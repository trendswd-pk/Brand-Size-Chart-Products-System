import {
  SIZE_CHART_CATEGORY,
  SIZE_CHART_STATUS,
  type SizeChart,
  type SizeChartCategory,
  type SizeChartStatus,
} from './sizeCharts'
import { ensureSeeded, readJson, requireUserId } from './demoStore'

export type SizeChartCategoryCounts = {
  updated: number
  pending: number
  total: number
}

export type DashboardSizeChartStats = {
  women: SizeChartCategoryCounts
  kids: SizeChartCategoryCounts
}

function loadCharts(): SizeChart[] {
  const userId = requireUserId()
  ensureSeeded(userId)
  return readJson<SizeChart[]>(userId, 'sizeCharts', [])
}

function countSizeCharts(category: SizeChartCategory, status: SizeChartStatus): number {
  return loadCharts().filter((c) => c.category === category && c.status === status).length
}

/** Lightweight counts for dashboard size chart cards. */
export async function fetchDashboardSizeChartStats(
  _signal?: AbortSignal
): Promise<DashboardSizeChartStats> {
  const womenUpdated = countSizeCharts(SIZE_CHART_CATEGORY.women, SIZE_CHART_STATUS.updated)
  const womenPending = countSizeCharts(SIZE_CHART_CATEGORY.women, SIZE_CHART_STATUS.pending)
  const kidsUpdated = countSizeCharts(SIZE_CHART_CATEGORY.kids, SIZE_CHART_STATUS.updated)
  const kidsPending = countSizeCharts(SIZE_CHART_CATEGORY.kids, SIZE_CHART_STATUS.pending)

  return {
    women: {
      updated: womenUpdated,
      pending: womenPending,
      total: womenUpdated + womenPending,
    },
    kids: {
      updated: kidsUpdated,
      pending: kidsPending,
      total: kidsUpdated + kidsPending,
    },
  }
}
