import { supabase } from './supabase'
import {
  SIZE_CHART_CATEGORY,
  SIZE_CHART_STATUS,
  type SizeChartCategory,
  type SizeChartStatus,
} from './sizeCharts'

export type SizeChartCategoryCounts = {
  updated: number
  pending: number
  total: number
}

export type DashboardSizeChartStats = {
  women: SizeChartCategoryCounts
  kids: SizeChartCategoryCounts
}

async function countSizeCharts(
  category: SizeChartCategory,
  status: SizeChartStatus,
  signal?: AbortSignal
): Promise<number> {
  let q = supabase
    .from('size_charts')
    .select('id', { count: 'exact', head: true })
    .eq('category', category)
    .eq('status', status)
  if (signal) q = q.abortSignal(signal)
  const { count, error } = await q
  if (error) throw new Error(error.message)
  return count ?? 0
}

/** Lightweight head-only counts for dashboard cards (4 parallel requests). */
export async function fetchDashboardSizeChartStats(signal?: AbortSignal): Promise<DashboardSizeChartStats> {
  const [womenUpdated, womenPending, kidsUpdated, kidsPending] = await Promise.all([
    countSizeCharts(SIZE_CHART_CATEGORY.women, SIZE_CHART_STATUS.updated, signal),
    countSizeCharts(SIZE_CHART_CATEGORY.women, SIZE_CHART_STATUS.pending, signal),
    countSizeCharts(SIZE_CHART_CATEGORY.kids, SIZE_CHART_STATUS.updated, signal),
    countSizeCharts(SIZE_CHART_CATEGORY.kids, SIZE_CHART_STATUS.pending, signal),
  ])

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
