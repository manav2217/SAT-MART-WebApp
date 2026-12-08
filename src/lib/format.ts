/** How money, quantities and times are written everywhere in the dashboard. */

/** ₹1,23,456.50 → "₹1,23,456.5". Whole rupees have no decimals. */
export function rupees(paise: number): string {
  const sign = paise < 0 ? '-' : ''
  const value = Math.abs(paise) / 100
  return `${sign}₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

/** "27.5" → 2750. Null when it is not an amount of money. */
export function toPaise(text: string): number | null {
  const tidy = text.trim().replace(/[₹,\s]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(tidy)) return null
  const [whole = '0', fraction = ''] = tidy.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

/** 2750 → "27.5", for putting an amount into a text field. */
export function fromPaise(paise: number | null | undefined): string {
  if (paise == null) return ''
  return String(paise / 100)
}

/** "2.000" → "2", "0.250" → "0.25". */
export function qty(value: string | number): string {
  const number = Number(value)
  return Number.isFinite(number) ? String(number) : String(value)
}

const dateTime = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})
const dayOnly = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric' })

export function when(iso: string): string {
  return dateTime.format(new Date(iso))
}

export function weekday(isoDay: string): string {
  // A plain date: read it as local, not as midnight UTC.
  const [y = 1970, m = 1, d = 1] = isoDay.split('-').map(Number)
  return dayOnly.format(new Date(y, m - 1, d))
}

/** "3 min ago", "2 h ago", then the date. */
export function ago(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h ago`
  return when(iso)
}
