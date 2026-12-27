export function cn(...classes: (string | undefined | null | false)[]) {
  return classes.filter(Boolean).join(' ')
}

/** Translucent version of any CSS color, including `var(--token)`. */
export function tint(color: string, percent: number) {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`
}

export function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function hexToRgba(hex: string, alpha: number): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!result) return `rgba(0,0,0,${alpha})`
  return `rgba(${parseInt(result[1], 16)},${parseInt(result[2], 16)},${parseInt(result[3], 16)},${alpha})`
}

export function timeToMinutes(time: string): number {
  const value = time.trim()
  const match = value.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i)
  if (!match) return Number.NaN

  let hours = Number(match[1])
  const minutes = Number(match[2] ?? '0')
  const period = match[3]?.toUpperCase()

  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || minutes < 0 || minutes > 59) return Number.NaN
  if (period) {
    if (hours < 1 || hours > 12) return Number.NaN
    if (period === 'AM') hours = hours === 12 ? 0 : hours
    if (period === 'PM') hours = hours === 12 ? 12 : hours + 12
  } else if (hours < 0 || hours > 23) {
    return Number.NaN
  }

  return hours * 60 + minutes
}

export function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60) % 24
  const m = mins % 60
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`
}

export function formatShiftTime(start: string, end: string): string {
  const fmt = (t: string) => {
    const total = timeToMinutes(t)
    if (!Number.isFinite(total)) return t
    const h = Math.floor(total / 60) % 24
    const m = total % 60
    const period = h >= 12 ? 'PM' : 'AM'
    const hour = h % 12 || 12
    return m === 0 ? `${hour}${period}` : `${hour}:${m.toString().padStart(2,'0')}${period}`
  }
  return `${fmt(start)} – ${fmt(end)}`
}

export function getDaysInMonth(year: number, month: number): Date[] {
  const days: Date[] = []
  const date = new Date(year, month, 1)
  while (date.getMonth() === month) {
    days.push(new Date(date))
    date.setDate(date.getDate() + 1)
  }
  return days
}

export function getWeekStart(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() - day)
  d.setHours(0, 0, 0, 0)
  return d
}

/** YYYY-MM-DD in the store's own time zone. toISOString() rolls over in the evening. */
export function localDateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
