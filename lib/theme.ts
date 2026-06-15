/** localStorage key for light/dark preference (must match ThemeInit + Sidebar). */
export const THEME_STORAGE_KEY = 'theme'

export type ThemePreference = 'light' | 'dark'

export function readStoredTheme(): ThemePreference | null {
  if (typeof window === 'undefined') return null
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

/** App default when nothing is stored (new users / cleared storage). */
export function getDefaultTheme(): ThemePreference {
  return 'dark'
}
