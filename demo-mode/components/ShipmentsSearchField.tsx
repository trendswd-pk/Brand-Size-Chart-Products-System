'use client'

import { memo, useEffect, useState } from 'react'

export const SEARCH_DEBOUNCE_MS = 300

type Props = {
  onNeedleChange: (needle: string) => void
  debounceMs?: number
  className?: string
  placeholder?: string
  'aria-label'?: string
}

/** Debounced search input — local state avoids parent re-renders on every keystroke. */
function SearchFieldInner({
  onNeedleChange,
  debounceMs = SEARCH_DEBOUNCE_MS,
  className,
  placeholder,
  'aria-label': ariaLabel,
}: Props) {
  const [value, setValue] = useState('')
  useEffect(() => {
    const q = value.replace(/\s+/g, ' ').trim()
    if (!q) {
      onNeedleChange('')
      return
    }
    const id = window.setTimeout(() => onNeedleChange(q), debounceMs)
    return () => window.clearTimeout(id)
  }, [value, debounceMs, onNeedleChange])

  return (
    <input
      type="search"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      placeholder={placeholder}
      className={className}
      aria-label={ariaLabel}
    />
  )
}

export const ShipmentsSearchField = memo(SearchFieldInner)
