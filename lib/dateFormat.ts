export function formatDisplayDate(val: string | null | undefined): string {
  if (!val || String(val).trim() === '') return '—'
  const s = String(val).trim()

  let d: Date | null = null

  // YYYY-MM-DD (or ISO)
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const dateKey = s.slice(0, 10)
    d = new Date(`${dateKey}T00:00:00`)
  } else {
    // DD/MM/YYYY
    const ddmmyyyy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (ddmmyyyy) {
      const [, dd, mm, yyyy] = ddmmyyyy
      d = new Date(parseInt(yyyy, 10), parseInt(mm, 10) - 1, parseInt(dd, 10))
    } else {
      const parsed = new Date(s)
      d = Number.isNaN(parsed.getTime()) ? null : parsed
    }
  }

  if (!d || Number.isNaN(d.getTime())) return s

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d)
}

