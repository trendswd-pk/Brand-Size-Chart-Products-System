import { PRODUCT_STATUS, type ProductDetail, type ProductStatus } from './productDetails'
import { ensureSeeded, readJson, requireUserId } from './demoStore'

export type DashboardProductStats = {
  total: number
  pending: number
  processing: number
  updated: number
}

function loadProducts(): ProductDetail[] {
  const userId = requireUserId()
  ensureSeeded(userId)
  return readJson<ProductDetail[]>(userId, 'products', [])
}

function countProducts(status?: ProductStatus): number {
  const products = loadProducts()
  if (!status) return products.length
  return products.filter((p) => p.status === status).length
}

/** Lightweight counts for dashboard product cards. */
export async function fetchDashboardProductStats(): Promise<DashboardProductStats> {
  return {
    total: countProducts(),
    pending: countProducts(PRODUCT_STATUS.pending),
    processing: countProducts(PRODUCT_STATUS.processing),
    updated: countProducts(PRODUCT_STATUS.updated),
  }
}
