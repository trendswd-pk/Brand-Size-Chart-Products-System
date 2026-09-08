'use client'

import { useLayoutEffect } from 'react'
import { readStoredTheme, getDefaultTheme } from '@/lib/theme'
import { applyBusinessBranding, readCachedBusinessProfile } from '@/lib/businessProfile'

/**
 * Applies `dark` on `<html>` and cached business branding before paint so login and first shell load match saved prefs.
 */
export default function ThemeInit() {
  useLayoutEffect(() => {
    const t = readStoredTheme() ?? getDefaultTheme()
    document.documentElement.classList.toggle('dark', t === 'dark')
    applyBusinessBranding(readCachedBusinessProfile())
  }, [])

  return null
}
