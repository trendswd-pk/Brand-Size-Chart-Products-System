'use client'

import { useState, type ReactNode } from 'react'
import { Info } from 'lucide-react'

const fieldInfoTooltipClass =
  'absolute left-0 top-full z-30 mt-1 w-[min(20rem,calc(100vw-3rem))] rounded-md border border-gray-200 bg-white px-2.5 py-2 text-left text-[11px] leading-relaxed text-gray-600 shadow-lg dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300'

type FieldInfoIconProps = {
  ariaLabel: string
  title?: string
  children: ReactNode
}

export default function FieldInfoIcon({ ariaLabel, title, children }: FieldInfoIconProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onBlur={() => setOpen(false)}
        className="inline-flex h-5 w-5 items-center justify-center rounded text-gray-400 hover:text-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:text-gray-500 dark:hover:text-primary-300"
        aria-label={ariaLabel}
        aria-expanded={open}
        title={title}
      >
        <Info className="h-3.5 w-3.5" aria-hidden />
      </button>
      {open ? (
        <div role="tooltip" className={fieldInfoTooltipClass}>
          {children}
        </div>
      ) : null}
    </div>
  )
}
