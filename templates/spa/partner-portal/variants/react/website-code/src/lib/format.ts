import type { Address, Contact } from '../data/types'

/**
 * The single currency the portal displays and asks for. Amounts are formatted with Intl for this locale and
 * code ("$48,000"); form hints and messages use the labels below. Dataverse money values are shown as stored,
 * so the records' transaction currency must match (see README "Currency").
 */
export const CURRENCY = {
  code: 'USD',
  locale: 'en-US',
  symbol: '$',
  /** Hint under money inputs. */
  hint: 'In US dollars (USD)',
  /** Phrase for validation messages: "Enter an estimated revenue of 0 or more, in US dollars". */
  inWords: 'in US dollars',
} as const

const currencyCents = new Intl.NumberFormat(CURRENCY.locale, { style: 'currency', currency: CURRENCY.code, minimumFractionDigits: 2, maximumFractionDigits: 2 })
const currencyWhole = new Intl.NumberFormat(CURRENCY.locale, { style: 'currency', currency: CURRENCY.code, minimumFractionDigits: 0, maximumFractionDigits: 0 })
const currencyCompact = new Intl.NumberFormat(CURRENCY.locale, {
  style: 'currency',
  currency: CURRENCY.code,
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
})
const decimal = new Intl.NumberFormat(CURRENCY.locale)
const percent = new Intl.NumberFormat(CURRENCY.locale, { style: 'percent', maximumFractionDigits: 0 })
const relativeTime = new Intl.RelativeTimeFormat(CURRENCY.locale, { numeric: 'auto' })

export const formatNumber = (value: number) => decimal.format(value)
export const formatPercent = (ratio: number) => percent.format(ratio)
export const formatRelativeDay = (days: number) => relativeTime.format(days, 'day')

/**
 * Currency displays in whole dollars ("$48,000") by default; pass `{ cents: true }` for prices and
 * extended amounts ("$1,249.50"). Empty values display an em dash.
 */
export function formatCurrency(value?: number | null, options?: { cents?: boolean }): string {
  if (value === undefined || value === null || Number.isNaN(value)) return '—'
  return (options?.cents ? currencyCents : currencyWhole).format(value)
}

/** Compact currency for chart axes and KPIs: "$437.5K", "$1.2M", "$950". */
export function formatCompactCurrency(value: number): string {
  return (Math.abs(value) >= 1000 ? currencyCompact : currencyWhole).format(value)
}

function parseIsoDate(value: string): Date | null {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  const date = new Date(y, m - 1, d)
  return Number.isNaN(date.getTime()) ? null : date
}

// en-US medium style gives "Oct 21, 2026" consistently (en-CA adds a period in some ICU versions).
const mediumDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' })

/** Dates display unambiguously as "Oct 21, 2026". Accepts YYYY-MM-DD or full ISO strings. */
export function formatDate(value?: string): string {
  if (!value) return '—'
  const date = parseIsoDate(value)
  return date ? mediumDate.format(date) : value
}

export const localIsoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Compare calendar dates in the visitor's time zone, without dividing a DST-shortened day by 24 hours. */
export function daysUntil(iso?: string): number | undefined {
  if (!iso) return undefined
  const now = new Date()
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const date = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)
  return Number.isFinite(date) ? (date - today) / 86_400_000 : undefined
}

export function deadlineWindow(days: number | undefined) {
  if (days === undefined) return undefined
  if (days < 0) return 'overdue'
  return days <= 7 ? 'upcoming' : 'later'
}

/** Numeric MM/DD/YYYY date for CSV exports and other machine-friendly output. */
export function formatDateNumeric(value?: string): string {
  if (!value) return ''
  const [y, m, d] = value.slice(0, 10).split('-')
  if (!y || !m || !d) return value
  return `${m}/${d}/${y}`
}

export function formatDateTime(value?: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return formatDate(value)
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return `${value.length > 10 ? mediumDate.format(date) : formatDate(value)} ${time}`
}

export function fullName(c?: Pick<Contact, 'firstName' | 'lastName'>): string {
  if (!c) return '—'
  return `${c.firstName} ${c.lastName}`.trim()
}

export function formatAddress(a?: Address): string {
  if (!a) return ''
  const cityLine = [a.city, a.state].filter(Boolean).join(', ') + (a.postalCode ? ` ${a.postalCode}` : '')
  return [a.line1, a.line2, a.line3, cityLine.trim(), a.country].filter(Boolean).join(', ')
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00')
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

let seq = 0
export function newId(prefix: string): string {
  seq += 1
  return `${prefix}-${Date.now().toString(36)}${seq}`
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map(p => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
}
