import { recordRequestDeduped } from '@/lib/requestProfiler'

export type BusinessProfile = {
  businessName: string
  logoUrl: string
  updatedAt?: string
}

export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  businessName: 'ShaPosh',
  logoUrl: '',
}

let businessProfileInflight: Promise<BusinessProfile> | null = null

const BUSINESS_PROFILE_CACHE_KEY = 'shaposh-business-profile'
const BUSINESS_LOGO_CACHE_KEY = 'shaposh-business-logo-url'
const BUSINESS_NAME_CACHE_KEY = 'shaposh-business-name'

export function getBusinessNameInitials(name: string): string {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) {
    const word = parts[0]
    return (word.length >= 3 ? word.slice(0, 3) : word).toUpperCase()
  }
  return parts
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 4)
    .toUpperCase()
}

function cacheBusinessProfile(profile: BusinessProfile): void {
  if (typeof window === 'undefined') return
  const name = String(profile.businessName ?? '').trim()
  const logo = String(profile.logoUrl ?? '').trim()
  try {
    if (name) window.localStorage.setItem(BUSINESS_NAME_CACHE_KEY, name)
    else window.localStorage.removeItem(BUSINESS_NAME_CACHE_KEY)
    if (logo) window.localStorage.setItem(BUSINESS_LOGO_CACHE_KEY, logo)
    else window.localStorage.removeItem(BUSINESS_LOGO_CACHE_KEY)
    window.localStorage.setItem(
      BUSINESS_PROFILE_CACHE_KEY,
      JSON.stringify({
        businessName: name,
        logoUrl: logo,
        updatedAt: profile.updatedAt,
      })
    )
  } catch {
    // ignore cache errors
  }
}

export function readCachedBusinessProfile(): BusinessProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_BUSINESS_PROFILE }
  try {
    const raw = window.localStorage.getItem(BUSINESS_PROFILE_CACHE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BusinessProfile>
      return {
        businessName: String(parsed.businessName ?? '').trim() || DEFAULT_BUSINESS_PROFILE.businessName,
        logoUrl: String(parsed.logoUrl ?? '').trim(),
        updatedAt: parsed.updatedAt,
      }
    }
  } catch {
    // fall through
  }
  return {
    businessName: readCachedBusinessName() || DEFAULT_BUSINESS_PROFILE.businessName,
    logoUrl: readCachedBusinessLogoUrl(),
  }
}

export function readCachedBusinessLogoUrl(): string {
  if (typeof window === 'undefined') return ''
  try {
    return String(window.localStorage.getItem(BUSINESS_LOGO_CACHE_KEY) ?? '').trim()
  } catch {
    return ''
  }
}

export function readCachedBusinessName(): string {
  if (typeof window === 'undefined') return ''
  try {
    return String(window.localStorage.getItem(BUSINESS_NAME_CACHE_KEY) ?? '').trim()
  } catch {
    return ''
  }
}

export function invalidateBusinessProfileCache(): void {
  businessProfileInflight = null
}

export async function fetchBusinessProfile(signal?: AbortSignal): Promise<BusinessProfile> {
  if (!signal && businessProfileInflight) {
    recordRequestDeduped('/api/business-profile')
    return businessProfileInflight
  }

  const req = (async () => {
    const res = await fetch('/api/business-profile', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      signal,
    })
    if (!res.ok) {
      throw new Error('Failed to load business profile')
    }
    const data = (await res.json()) as BusinessProfile
    const profile = {
      businessName: String(data.businessName ?? '').trim() || DEFAULT_BUSINESS_PROFILE.businessName,
      logoUrl: String(data.logoUrl ?? '').trim(),
      updatedAt: data.updatedAt,
    }
    cacheBusinessProfile(profile)
    return profile
  })()

  if (!signal) {
    businessProfileInflight = req
    req.finally(() => {
      if (businessProfileInflight === req) businessProfileInflight = null
    })
  }

  return req
}

export async function updateBusinessProfile(input: { businessName: string; logoUrl: string }): Promise<void> {
  const res = await fetch('/api/business-profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify({
      businessName: input.businessName,
      logoUrl: input.logoUrl,
    }),
  })
  const payload = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to update business profile')
  }
  invalidateBusinessProfileCache()
  cacheBusinessProfile({
    businessName: input.businessName.trim(),
    logoUrl: input.logoUrl.trim(),
  })
}

export async function uploadBusinessLogo(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch('/api/business-profile/logo-upload', {
    method: 'POST',
    credentials: 'include',
    body: form,
  })
  const payload = (await res.json().catch(() => ({}))) as { error?: string; logoUrl?: string }
  if (!res.ok || !payload.logoUrl) {
    throw new Error(payload.error || 'Logo upload failed')
  }
  return payload.logoUrl
}

function withCacheBust(url: string): string {
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}v=${Date.now()}`
}

export function applyBusinessFavicon(logoUrl: string | null | undefined): void {
  if (typeof document === 'undefined') return
  const clean = String(logoUrl ?? '').trim()
  if (!clean) return
  const href = withCacheBust(clean)
  const selectors = [
    'link[rel="icon"]',
    'link[rel="shortcut icon"]',
    'link[rel="apple-touch-icon"]',
  ]
  selectors.forEach((selector) => {
    let link = document.head.querySelector(selector) as HTMLLinkElement | null
    if (!link) {
      link = document.createElement('link')
      if (selector.includes('shortcut')) link.rel = 'shortcut icon'
      else if (selector.includes('apple-touch-icon')) link.rel = 'apple-touch-icon'
      else link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.href = href
  })
}

export function applyBusinessBranding(profile: Pick<BusinessProfile, 'businessName' | 'logoUrl'>): void {
  if (typeof document === 'undefined') return
  const name = String(profile.businessName ?? '').trim() || DEFAULT_BUSINESS_PROFILE.businessName
  const logoUrl = String(profile.logoUrl ?? '').trim()
  document.title = `${name} — Size Chart`
  const description = `${name} — Women and kids garment size chart management.`
  const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
    let el = document.head.querySelector(`${selector}[${attr}="${key}"]`) as HTMLMetaElement | null
    if (!el) {
      el = document.createElement('meta')
      el.setAttribute(attr, key)
      document.head.appendChild(el)
    }
    el.content = content
  }
  setMeta('meta', 'name', 'application-name', name)
  setMeta('meta', 'name', 'description', description)
  setMeta('meta', 'property', 'og:title', `${name} — Size Chart`)
  setMeta('meta', 'property', 'og:description', description)
  applyBusinessFavicon(logoUrl)
}

export const BUSINESS_PROFILE_UPDATED_EVENT = 'business-profile-updated'

export function notifyBusinessProfileUpdated(): void {
  if (typeof window === 'undefined') return
  invalidateBusinessProfileCache()
  window.dispatchEvent(new Event(BUSINESS_PROFILE_UPDATED_EVENT))
}
