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
  DEFAULT_SIZE_VARIANTS,
  SIZE_VARIANTS_UPDATED_EVENT,
  persistSizeVariants,
  fetchSizeVariants,
  readCachedSizeVariants,
  autoSelectSizesForCategory,
  sizesForCategory,
  type SizeVariants,
  type GarmentTypeRow,
  type StyleSetRow,
} from '@/lib/sizeVariants'
import { SIZE_CHART_CATEGORY, type SizeChartCategory } from '@/lib/sizeCharts'

type SizeVariantsContextValue = {
  variants: SizeVariants
  loading: boolean
  refreshVariants: () => Promise<void>
  sizesForCategory: (category: SizeChartCategory) => string[]
  autoSelectSizesForCategory: (category: SizeChartCategory) => string[]
  garmentTypeRows: GarmentTypeRow[]
  styleSetRows: StyleSetRow[]
}

const SizeVariantsContext = createContext<SizeVariantsContextValue | null>(null)

export function SizeVariantsProvider({ children }: { children: React.ReactNode }) {
  const [variants, setVariants] = useState<SizeVariants>(DEFAULT_SIZE_VARIANTS)
  const [loading, setLoading] = useState(true)

  // Persist without notify — cacheSizeVariants also dispatches, which would re-enter this provider.
  const applyVariants = useCallback((next: SizeVariants) => {
    setVariants(next)
    persistSizeVariants(next)
  }, [])

  const refreshVariants = useCallback(async () => {
    try {
      const next = await fetchSizeVariants()
      applyVariants(next)
    } catch {
      applyVariants(readCachedSizeVariants())
    }
  }, [applyVariants])

  useLayoutEffect(() => {
    applyVariants(readCachedSizeVariants())
  }, [applyVariants])

  useEffect(() => {
    let mounted = true
    setLoading(true)
    void (async () => {
      try {
        const next = await fetchSizeVariants()
        if (mounted) applyVariants(next)
      } catch {
        if (mounted) applyVariants(readCachedSizeVariants())
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [applyVariants])

  useEffect(() => {
    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<SizeVariants>).detail
      // Sender already persisted; only update React state (never re-broadcast).
      if (detail) setVariants(detail)
    }
    window.addEventListener(SIZE_VARIANTS_UPDATED_EVENT, onUpdated as EventListener)
    return () => window.removeEventListener(SIZE_VARIANTS_UPDATED_EVENT, onUpdated as EventListener)
  }, [])

  const getSizesForCategory = useCallback(
    (category: SizeChartCategory) => sizesForCategory(category, variants),
    [variants]
  )

  const getAutoSelectSizesForCategory = useCallback(
    (category: SizeChartCategory) => autoSelectSizesForCategory(category, variants),
    [variants]
  )

  const value = useMemo(
    () => ({
      variants,
      loading,
      refreshVariants,
      sizesForCategory: getSizesForCategory,
      autoSelectSizesForCategory: getAutoSelectSizesForCategory,
      garmentTypeRows: variants.garmentTypeRows,
      styleSetRows: variants.styleSetRows,
    }),
    [variants, loading, refreshVariants, getSizesForCategory, getAutoSelectSizesForCategory]
  )

  return <SizeVariantsContext.Provider value={value}>{children}</SizeVariantsContext.Provider>
}

export function useSizeVariants(): SizeVariantsContextValue {
  const ctx = useContext(SizeVariantsContext)
  if (!ctx) {
    return {
      variants: DEFAULT_SIZE_VARIANTS,
      loading: false,
      refreshVariants: async () => {},
      sizesForCategory: (category) =>
        category === SIZE_CHART_CATEGORY.kids
          ? DEFAULT_SIZE_VARIANTS.kidsSizes
          : DEFAULT_SIZE_VARIANTS.womenSizes,
      autoSelectSizesForCategory: (category) =>
        autoSelectSizesForCategory(category, DEFAULT_SIZE_VARIANTS),
      garmentTypeRows: DEFAULT_SIZE_VARIANTS.garmentTypeRows,
      styleSetRows: DEFAULT_SIZE_VARIANTS.styleSetRows,
    }
  }
  return ctx
}
