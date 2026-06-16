import { supabase } from './supabase'
import { PRODUCT_STATUS, type ProductStatus } from './productDetails'

export type DashboardProductStats = {
  total: number
  pending: number
  processing: number
  updated: number
}

async function countProducts(status?: ProductStatus): Promise<number> {
  let q = supabase
    .from('product_details')
    .select('id', { count: 'exact', head: true })

  if (status) q = q.eq('status', status)

  const { count, error } = await q
  if (error) throw new Error(error.message)
  return count ?? 0
}

/** Lightweight head-only counts for dashboard product cards (4 parallel requests). */
export async function fetchDashboardProductStats(): Promise<DashboardProductStats> {
  const [total, pending, processing, updated] = await Promise.all([
    countProducts(),
    countProducts(PRODUCT_STATUS.pending),
    countProducts(PRODUCT_STATUS.processing),
    countProducts(PRODUCT_STATUS.updated),
  ])

  return { total, pending, processing, updated }
}

