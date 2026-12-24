'use client'

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search } from 'lucide-react'

export type LaamSizeChartOption = {
  name: string
  id: string | number
}

type LaamSizeChartSelectProps = {
  value: string
  options: LaamSizeChartOption[]
  disabled?: boolean
  invalid?: boolean
  onChange: (next: string) => void
  buttonClassName: string
  searchPlaceholder?: string
  emptyLabel?: string
  listLabel?: string
  allowEmpty?: boolean
}

type MenuPosition = {
  top: number
  left: number
  width: number
  maxHeight: number
  openUp: boolean
}

type NavigableOption = {
  key: string
  value: string
  label: string
}

function duplicateNameSet(options: LaamSizeChartOption[]): Set<string> {
  const counts = new Map<string, number>()
  for (const option of options) {
    const key = option.name.trim().toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([name]) => name))
}

function optionLabel(option: LaamSizeChartOption, duplicates: Set<string>): string {
  if (duplicates.has(option.name.trim().toLowerCase())) {
    return `${option.name} (${option.id})`
  }
  return option.name
}

export default function LaamSizeChartSelect({
  value,
  options,
  disabled = false,
  invalid = false,
  onChange,
  buttonClassName,
  searchPlaceholder = 'Search size chart…',
  emptyLabel = '',
  listLabel = 'Size chart',
  allowEmpty = false,
}: LaamSizeChartSelectProps) {
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [position, setPosition] = useState<MenuPosition | null>(null)
  const duplicates = useMemo(() => duplicateNameSet(options), [options])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return options
    return options.filter((option) => {
      const label = optionLabel(option, duplicates).toLowerCase()
      return label.includes(needle) || String(option.id).includes(needle)
    })
  }, [duplicates, options, query])

  const navigable = useMemo<NavigableOption[]>(() => {
    const items: NavigableOption[] = []
    if (allowEmpty && !query.trim()) {
      items.push({ key: '__empty', value: '', label: emptyLabel || 'Clear' })
    }
    for (const option of filtered) {
      items.push({
        key: `${option.id}-${option.name}`,
        value: option.name,
        label: optionLabel(option, duplicates),
      })
    }
    return items
  }, [allowEmpty, duplicates, emptyLabel, filtered, query])

  const selected = options.find((option) => option.name === value) ?? null
  const selectedLabel = selected ? optionLabel(selected, duplicates) : value || emptyLabel

  const updatePosition = () => {
    const button = buttonRef.current
    if (!button) return
    const rect = button.getBoundingClientRect()
    const gap = 4
    const viewportPad = 8
    const spaceBelow = window.innerHeight - rect.bottom - gap - viewportPad
    const spaceAbove = rect.top - gap - viewportPad
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow
    const maxHeight = Math.max(160, Math.min(280, openUp ? spaceAbove : spaceBelow))
    setPosition({
      top: openUp ? rect.top - gap : rect.bottom + gap,
      left: rect.left,
      width: rect.width,
      maxHeight,
      openUp,
    })
  }

  const closeMenu = (restoreFocus = true) => {
    setOpen(false)
    if (restoreFocus) buttonRef.current?.focus()
  }

  const selectValue = (next: string) => {
    onChange(next)
    closeMenu()
  }

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
  }, [open])

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  useEffect(() => {
    if (!open) {
      setQuery('')
      setActiveIndex(0)
      return
    }
    const selectedIndex = navigable.findIndex((item) => item.value === value)
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    const timer = window.setTimeout(() => searchRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
    // Reset highlight from the current value only when the menu opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    setActiveIndex(0)
  }, [query])

  useEffect(() => {
    if (!open) return
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open, navigable.length])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeMenu()
      }
    }
    const onReposition = () => updatePosition()
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onReposition)
    window.addEventListener('scroll', onReposition, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onReposition)
      window.removeEventListener('scroll', onReposition, true)
    }
  }, [open])

  const onSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (navigable.length === 0) return
      setActiveIndex((current) => Math.min(current + 1, navigable.length - 1))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (navigable.length === 0) return
      setActiveIndex((current) => Math.max(current - 1, 0))
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      if (navigable.length > 0) setActiveIndex(navigable.length - 1)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const choice = navigable[activeIndex]
      if (choice) selectValue(choice.value)
      return
    }
    if (event.key === 'Tab') {
      closeMenu(false)
    }
  }

  const menu =
    open && position
      ? createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            aria-label={listLabel}
            className="fixed z-[80] overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg dark:border-gray-600 dark:bg-gray-800"
            style={{
              top: position.openUp ? undefined : position.top,
              bottom: position.openUp ? window.innerHeight - position.top : undefined,
              left: position.left,
              width: position.width,
              maxHeight: position.maxHeight,
            }}
          >
            <div className="flex items-center gap-2 border-b border-gray-200 px-2 py-1.5 dark:border-gray-600">
              <Search className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onSearchKeyDown}
                placeholder={searchPlaceholder}
                aria-controls={listId}
                aria-activedescendant={navigable[activeIndex] ? `${listId}-${activeIndex}` : undefined}
                className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none dark:text-gray-100"
                autoComplete="off"
              />
            </div>
            <ul className="overflow-y-auto overscroll-contain py-1" style={{ maxHeight: position.maxHeight - 42 }}>
              {navigable.length === 0 ? (
                <li className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">No matching option.</li>
              ) : (
                navigable.map((option, index) => {
                  const isSelected = option.value === value
                  const isActive = index === activeIndex
                  return (
                    <li key={option.key}>
                      <button
                        ref={(node) => {
                          optionRefs.current[index] = node
                        }}
                        id={`${listId}-${index}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => selectValue(option.value)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm ${
                          isActive
                            ? 'bg-primary-50 text-primary-800 dark:bg-primary-900/40 dark:text-primary-100'
                            : option.value
                              ? 'text-gray-800 hover:bg-gray-50 dark:text-gray-100 dark:hover:bg-gray-700'
                              : 'text-gray-500 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-700'
                        }`}
                      >
                        <span className="min-w-0 truncate">{option.label}</span>
                        {isSelected ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
                      </button>
                    </li>
                  )
                })
              )}
            </ul>
          </div>,
          document.body
        )
      : null

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={listLabel}
        aria-invalid={invalid}
        onClick={() => {
          if (disabled) return
          setOpen((current) => !current)
        }}
        onKeyDown={(event) => {
          if (disabled) return
          if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            setOpen(true)
          }
        }}
        className={`${buttonClassName} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60 ${
          invalid
            ? 'border-red-500 ring-2 ring-red-500/30 focus:border-red-500 focus:ring-red-500/40 dark:border-red-500'
            : ''
        }`}
      >
        <span className="min-w-0 truncate">{selectedLabel || emptyLabel || `Select ${listLabel.toLowerCase()}`}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-300" aria-hidden />
      </button>
      {menu}
    </div>
  )
}
