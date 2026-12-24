'use client'

import type { DashboardPayload } from '@/lib/dashboardTypes'

let cachedPayload: DashboardPayload | null = null
let inflight: Promise<DashboardPayload> | null = null

export function readDashboardCache(): DashboardPayload | null {
  return cachedPayload
}

export function writeDashboardCache(payload: DashboardPayload): void {
  cachedPayload = payload
}

export function clearDashboardCache(): void {
  cachedPayload = null
  inflight = null
}

export async function fetchDashboardPayload(): Promise<DashboardPayload> {
  if (inflight) return inflight

  inflight = (async () => {
    const res = await fetch('/api/dashboard', { credentials: 'include', cache: 'no-store' })
    const payload = (await res.json()) as DashboardPayload & { error?: string }
    if (!res.ok) throw new Error(payload.error || 'Failed to load dashboard.')
    writeDashboardCache(payload)
    return payload
  })()

  try {
    return await inflight
  } finally {
    inflight = null
  }
}
