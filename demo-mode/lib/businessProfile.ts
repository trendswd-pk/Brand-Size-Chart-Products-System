import { ensureSeeded, readJson, requireUserId, writeJson, currentUserId } from './demoStore'

export type BusinessProfile = {
  businessName: string
  logoUrl: string
  updatedAt?: string
}

export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  businessName: 'Trends WD',
  logoUrl: '',
}

let businessProfileInflight: Promise<BusinessProfile> | null = null

const BUSINESS_PROFILE_CACHE_KEY = 'trends-wd-business-profile'
const BUSINESS_LOGO_CACHE_KEY = 'trends-wd-business-logo-url'
const BUSINESS_NAME_CACHE_KEY = 'trends-wd-business-name'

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

function loadProfileForUser(userId: string): BusinessProfile {
  ensureSeeded(userId)
  const stored = readJson<BusinessProfile | null>(userId, 'businessProfile', null)
  if (!stored) {
    const profile = { ...DEFAULT_BUSINESS_PROFILE, updatedAt: new Date().toISOString() }
    writeJson(userId, 'businessProfile', profile)
    return profile
  }
  return {
    businessName: String(stored.businessName ?? '').trim() || DEFAULT_BUSINESS_PROFILE.businessName,
    logoUrl: String(stored.logoUrl ?? '').trim(),
    updatedAt: stored.updatedAt,
  }
}

export async function fetchBusinessProfile(_signal?: AbortSignal): Promise<BusinessProfile> {
  if (!_signal && businessProfileInflight) {
    return businessProfileInflight
  }

  const req = (async () => {
    const userId = currentUserId()
    if (!userId) {
      const profile = { ...DEFAULT_BUSINESS_PROFILE }
      cacheBusinessProfile(profile)
      return profile
    }
    const profile = loadProfileForUser(userId)
    cacheBusinessProfile(profile)
    return profile
  })()

  if (!_signal) {
    businessProfileInflight = req
    req.finally(() => {
      if (businessProfileInflight === req) businessProfileInflight = null
    })
  }

  return req
}

export async function updateBusinessProfile(input: { businessName: string; logoUrl: string }): Promise<void> {
  const userId = requireUserId()
  const profile: BusinessProfile = {
    businessName: input.businessName.trim() || DEFAULT_BUSINESS_PROFILE.businessName,
    logoUrl: input.logoUrl.trim(),
    updatedAt: new Date().toISOString(),
  }
  writeJson(userId, 'businessProfile', profile)
  invalidateBusinessProfileCache()
  cacheBusinessProfile(profile)
}

/** Demo: store logo as a data URL in localStorage (no upload server). */
export async function uploadBusinessLogo(file: File): Promise<string> {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Logo must be 2MB or smaller.')
  }
  const allowed = ['image/png', 'image/jpeg', 'image/webp']
  if (!allowed.includes(file.type)) {
    throw new Error('Logo must be PNG, JPG, or WEBP.')
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      if (!result) reject(new Error('Logo upload failed'))
      else resolve(result)
    }
    reader.onerror = () => reject(new Error('Logo upload failed'))
    reader.readAsDataURL(file)
  })
}

function withCacheBust(url: string): string {
  if (url.startsWith('data:')) return url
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
  document.title = `${name} Size Chart (Demo)`
  const description = `${name} — Women and kids garment size chart management (Demo Mode).`
  const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
    let el = document.head.querySelector(`${selector}[${attr}="${key}"]`) as HTMLMetaElement | null
    if (!el) {
      el = document.createElement('meta')
      el.setAttribute(attr, key)
      document.head.appendChild(el)
    }
    el.content = content
  }
  setMeta('meta', 'name', 'application-name', `${name} (Demo)`)
  setMeta('meta', 'name', 'description', description)
  setMeta('meta', 'property', 'og:title', `${name} Size Chart (Demo)`)
  setMeta('meta', 'property', 'og:description', description)
  applyBusinessFavicon(logoUrl)
}

export const BUSINESS_PROFILE_UPDATED_EVENT = 'business-profile-updated'

export function notifyBusinessProfileUpdated(): void {
  if (typeof window === 'undefined') return
  invalidateBusinessProfileCache()
  window.dispatchEvent(new Event(BUSINESS_PROFILE_UPDATED_EVENT))
}
