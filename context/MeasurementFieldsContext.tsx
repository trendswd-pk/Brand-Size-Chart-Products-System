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
  DEFAULT_MEASUREMENT_FIELDS,
  MEASUREMENT_FIELDS_UPDATED_EVENT,
  persistMeasurementFields,
  fetchMeasurementFields,
  fieldsForProfile,
  readCachedMeasurementFields,
  type MeasurementFieldDef,
  type MeasurementFieldsCatalog,
} from '@/lib/measurementFields'
import type { MeasurementProfile } from '@/lib/sizeVariants'

type MeasurementFieldsContextValue = {
  catalog: MeasurementFieldsCatalog
  loading: boolean
  refreshMeasurementFields: () => Promise<void>
  fieldsForProfile: (profile: MeasurementProfile) => MeasurementFieldDef[]
}

const MeasurementFieldsContext = createContext<MeasurementFieldsContextValue | null>(null)

export function MeasurementFieldsProvider({ children }: { children: React.ReactNode }) {
  const [catalog, setCatalog] = useState<MeasurementFieldsCatalog>(DEFAULT_MEASUREMENT_FIELDS)
  const [loading, setLoading] = useState(true)

  // Persist without notify — cacheMeasurementFields also dispatches, which would re-enter this provider.
  const applyCatalog = useCallback((next: MeasurementFieldsCatalog) => {
    setCatalog(next)
    persistMeasurementFields(next)
  }, [])

  const refreshMeasurementFields = useCallback(async () => {
    try {
      const next = await fetchMeasurementFields()
      applyCatalog(next)
    } catch {
      applyCatalog(readCachedMeasurementFields())
    }
  }, [applyCatalog])

  useLayoutEffect(() => {
    applyCatalog(readCachedMeasurementFields())
  }, [applyCatalog])

  useEffect(() => {
    let mounted = true
    setLoading(true)
    void (async () => {
      try {
        const next = await fetchMeasurementFields()
        if (mounted) applyCatalog(next)
      } catch {
        if (mounted) applyCatalog(readCachedMeasurementFields())
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [applyCatalog])

  useEffect(() => {
    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<MeasurementFieldsCatalog>).detail
      // Sender already persisted; only update React state (never re-broadcast).
      if (detail) setCatalog(detail)
    }
    window.addEventListener(MEASUREMENT_FIELDS_UPDATED_EVENT, onUpdated as EventListener)
    return () => window.removeEventListener(MEASUREMENT_FIELDS_UPDATED_EVENT, onUpdated as EventListener)
  }, [])

  const getFieldsForProfile = useCallback(
    (profile: MeasurementProfile) => fieldsForProfile(profile, catalog),
    [catalog]
  )

  const value = useMemo(
    () => ({
      catalog,
      loading,
      refreshMeasurementFields,
      fieldsForProfile: getFieldsForProfile,
    }),
    [catalog, loading, refreshMeasurementFields, getFieldsForProfile]
  )

  return <MeasurementFieldsContext.Provider value={value}>{children}</MeasurementFieldsContext.Provider>
}

export function useMeasurementFields(): MeasurementFieldsContextValue {
  const ctx = useContext(MeasurementFieldsContext)
  if (!ctx) {
    return {
      catalog: DEFAULT_MEASUREMENT_FIELDS,
      loading: false,
      refreshMeasurementFields: async () => {},
      fieldsForProfile: (profile) => fieldsForProfile(profile, DEFAULT_MEASUREMENT_FIELDS),
    }
  }
  return ctx
}
