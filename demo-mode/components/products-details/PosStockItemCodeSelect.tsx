'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronsUpDown, Loader2, Search, X } from 'lucide-react'
import { searchUniquePosStockNames } from '@/lib/posStockProductLookup'

const inputClass =
  'w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

const MIN_QUERY_CHARS = 2
const SEARCH_DEBOUNCE_MS = 280
const RESULT_LIMIT = 40

type PosStockItemCodeSelectProps = {
  id?: string
  value: string
  onChange: (next: string) => void
  disabled?: boolean
  required?: boolean
  /** When the parent form is open. */
  open?: boolean
}

export default function PosStockItemCodeSelect({
  id = 'product-item-code',
  value,
  onChange,
  disabled = false,
  required = false,
  open = true,
}: PosStockItemCodeSelectProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const searchSeqRef = useRef(0)
  const [names, setNames] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open) {
      setMenuOpen(false)
      setQuery('')
      setNames([])
      setError(null)
      setLoading(false)
    }
  }, [open])

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setMenuOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [menuOpen])

  // Debounced typeahead — only search what the user typed (no full POS dump).
  useEffect(() => {
    if (!open || !menuOpen) return

    const needle = query.trim()
    if (needle.length < MIN_QUERY_CHARS) {
      setNames([])
      setError(null)
      setLoading(false)
      return
    }

    let cancelled = false
    const seq = ++searchSeqRef.current
    setLoading(true)
    setError(null)

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const rows = await searchUniquePosStockNames(needle, RESULT_LIMIT)
          if (cancelled || seq !== searchSeqRef.current) return
          setNames(rows)
        } catch (err) {
          if (cancelled || seq !== searchSeqRef.current) return
          setError(err instanceof Error ? err.message : 'Failed to search POS Stock names.')
          setNames([])
        } finally {
          if (!cancelled && seq === searchSeqRef.current) setLoading(false)
        }
      })()
    }, SEARCH_DEBOUNCE_MS)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [open, menuOpen, query])

  const selectName = (name: string) => {
    onChange(name)
    setMenuOpen(false)
    setQuery('')
    setNames([])
  }

  const clearValue = () => {
    if (disabled) return
    onChange('')
    setQuery('')
    setNames([])
    setMenuOpen(true)
  }

  const queryLen = query.trim().length
  const showHint = menuOpen && queryLen < MIN_QUERY_CHARS && !loading

  return (
    <div ref={rootRef} className="relative min-w-0">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
          aria-hidden
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={menuOpen}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          autoComplete="off"
          value={menuOpen ? query : value}
          onChange={(e) => {
            const next = e.target.value
            setQuery(next)
            if (!menuOpen) setMenuOpen(true)
            // Keep form value in sync while typing so POS autofill can run on exact match.
            onChange(next)
          }}
          onFocus={() => {
            setQuery(value)
            setMenuOpen(true)
          }}
          placeholder="Type to search POS Stock Name…"
          className={`${inputClass} pl-9 pr-16`}
          disabled={disabled}
          required={required}
        />
        <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
          {value && !disabled ? (
            <button
              type="button"
              onClick={clearValue}
              className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:hover:bg-gray-600 dark:hover:text-gray-100"
              aria-label="Clear item code"
              tabIndex={-1}
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (disabled) return
              setQuery(value)
              setMenuOpen((prev) => !prev)
            }}
            disabled={disabled}
            className="rounded p-1.5 text-gray-500 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50 dark:hover:bg-gray-600"
            aria-label="Toggle POS Stock name list"
            tabIndex={-1}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <ChevronsUpDown className="h-4 w-4" aria-hidden />
            )}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div
          id={`${id}-listbox`}
          role="listbox"
          aria-label="POS Stock names"
          className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto overscroll-contain rounded-md border border-gray-200 bg-white shadow-lg dark:border-gray-600 dark:bg-gray-800"
        >
          {showHint ? (
            <p className="px-3 py-3 text-sm text-gray-500 dark:text-gray-400">
              Type at least {MIN_QUERY_CHARS} characters to search unique POS Stock names.
            </p>
          ) : loading && names.length === 0 ? (
            <p className="px-3 py-3 text-sm text-gray-500 dark:text-gray-400">Searching…</p>
          ) : error && names.length === 0 ? (
            <p className="px-3 py-3 text-sm text-red-600 dark:text-red-400">{error}</p>
          ) : names.length === 0 ? (
            <p className="px-3 py-3 text-sm text-gray-500 dark:text-gray-400">
              No names match “{query.trim()}”.
            </p>
          ) : (
            <ul className="py-1">
              {names.map((name) => {
                const selected = name.trim().toLowerCase() === value.trim().toLowerCase()
                return (
                  <li key={name}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => selectName(name)}
                      className={`flex w-full px-3 py-2 text-left text-sm focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500 ${
                        selected
                          ? 'bg-primary-50 font-medium text-primary-900 dark:bg-primary-900/40 dark:text-primary-100'
                          : 'text-gray-900 hover:bg-gray-50 dark:text-gray-100 dark:hover:bg-gray-700/60'
                      }`}
                    >
                      <span className="truncate">{name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      ) : null}

      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
        Search unique POS Stock Name values as you type
        {names.length > 0 ? ` · ${names.length} shown` : ''}.
      </p>
    </div>
  )
}
