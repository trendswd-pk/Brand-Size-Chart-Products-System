'use client'

const REVISION_STORAGE_KEY = 'trends-wd-dashboard-data-revision'
const REVISION_EVENT_NAME = 'trends-wd-dashboard-data-revision'

let memoryRevision = 0

function toRevision(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function getDashboardDataRevision(): number {
  if (typeof window === 'undefined') return memoryRevision
  try {
    const stored = toRevision(window.localStorage.getItem(REVISION_STORAGE_KEY))
    if (stored > memoryRevision) memoryRevision = stored
  } catch {}
  return memoryRevision
}

export function bumpDashboardDataRevision(): number {
  const next = Date.now()
  memoryRevision = next
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(REVISION_STORAGE_KEY, String(next))
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent(REVISION_EVENT_NAME, { detail: next }))
    } catch {}
  }
  return next
}

export function subscribeDashboardDataRevision(onChange: (revision: number) => void): () => void {
  if (typeof window === 'undefined') return () => {}

  const onLocal = (ev: Event) => {
    const rev = toRevision((ev as CustomEvent<number>).detail)
    if (rev <= 0) return
    memoryRevision = Math.max(memoryRevision, rev)
    onChange(memoryRevision)
  }

  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== REVISION_STORAGE_KEY) return
    const rev = toRevision(ev.newValue)
    if (rev <= 0) return
    memoryRevision = Math.max(memoryRevision, rev)
    onChange(memoryRevision)
  }

  window.addEventListener(REVISION_EVENT_NAME, onLocal as EventListener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(REVISION_EVENT_NAME, onLocal as EventListener)
    window.removeEventListener('storage', onStorage)
  }
}

