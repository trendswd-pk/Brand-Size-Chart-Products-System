'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import {
  applyBusinessBranding,
  BUSINESS_PROFILE_UPDATED_EVENT,
  DEFAULT_BUSINESS_PROFILE,
  fetchBusinessProfile,
  getBusinessNameInitials,
  readCachedBusinessProfile,
  type BusinessProfile,
} from '@/lib/businessProfile'

type BusinessProfileContextValue = {
  profile: BusinessProfile
  loading: boolean
  initials: string
  refreshProfile: () => Promise<void>
}

const BusinessProfileContext = createContext<BusinessProfileContextValue | null>(null)

export function BusinessProfileProvider({ children }: { children: React.ReactNode }) {
  // Must match server HTML on first paint — never read localStorage in useState initializer.
  const [profile, setProfile] = useState<BusinessProfile>(DEFAULT_BUSINESS_PROFILE)
  const [loading, setLoading] = useState(true)

  const applyProfile = useCallback((next: BusinessProfile) => {
    setProfile(next)
    applyBusinessBranding(next)
  }, [])

  const refreshProfile = useCallback(async () => {
    try {
      const next = await fetchBusinessProfile()
      applyProfile(next)
    } catch {
      const cached = readCachedBusinessProfile()
      applyProfile(cached)
    }
  }, [applyProfile])

  useLayoutEffect(() => {
    applyProfile(readCachedBusinessProfile())
  }, [applyProfile])

  useEffect(() => {
    let mounted = true
    setLoading(true)
    void (async () => {
      try {
        const next = await fetchBusinessProfile()
        if (!mounted) return
        applyProfile(next)
      } catch {
        if (!mounted) return
        applyProfile(readCachedBusinessProfile())
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [applyProfile])

  useEffect(() => {
    const onUpdated = () => {
      void refreshProfile()
    }
    window.addEventListener(BUSINESS_PROFILE_UPDATED_EVENT, onUpdated)
    return () => window.removeEventListener(BUSINESS_PROFILE_UPDATED_EVENT, onUpdated)
  }, [refreshProfile])

  const value = useMemo(
    () => ({
      profile,
      loading,
      initials: getBusinessNameInitials(profile.businessName),
      refreshProfile,
    }),
    [profile, loading, refreshProfile]
  )

  return <BusinessProfileContext.Provider value={value}>{children}</BusinessProfileContext.Provider>
}

export function useBusinessProfile(): BusinessProfileContextValue {
  const ctx = useContext(BusinessProfileContext)
  if (!ctx) {
    throw new Error('useBusinessProfile must be used within BusinessProfileProvider')
  }
  return ctx
}
