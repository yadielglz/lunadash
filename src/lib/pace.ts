export type PaceTone = 'success' | 'warning' | 'danger'

/** Goal met at 100%, close from 80%, behind below that. */
export function paceTone(percent: number): PaceTone {
  if (percent >= 100) return 'success'
  return percent >= 80 ? 'warning' : 'danger'
}

const TOKEN: Record<PaceTone, string> = { success: 'good', warning: 'warn', danger: 'danger' }

/** Fill color for bars and dots. */
export function paceColor(percent: number) {
  return `var(--status-${TOKEN[paceTone(percent)]})`
}

/** Darker partner that stays readable as text. */
export function paceTextColor(percent: number) {
  return `var(--status-${TOKEN[paceTone(percent)]}-text)`
}
