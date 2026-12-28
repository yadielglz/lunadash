import { forwardRef } from 'react'
import { paceTextColor } from '../../../lib/pace'
import type { CommissionSnapshot } from '../../../store/commissionSnapshotStore'

// 11 x 8.5 inches at 96 px per inch. Rendered at LETTER_PIXEL_RATIO it prints at 300 dpi.
const WIDTH = 1056
const HEIGHT = 816
export const LETTER_PIXEL_RATIO = 3.125
const ROWS_HEIGHT = 476

type Metric = {
  label: string
  value: 'accessories' | 'revenue' | 'vaf' | 'voiceLines' | 'bts'
  goal: 'accessoryGoal' | 'revenueGoal' | 'vafGoal' | 'voiceLinesGoal' | 'btsGoal'
  money?: boolean
  /** The board averages these across the team instead of adding them up. */
  average?: boolean
}

const METRICS: Metric[] = [
  { label: 'Accessories', value: 'accessories', goal: 'accessoryGoal', money: true },
  { label: 'Revenue', value: 'revenue', goal: 'revenueGoal', money: true, average: true },
  { label: 'VAF', value: 'vaf', goal: 'vafGoal', money: true, average: true },
  { label: 'Voice lines', value: 'voiceLines', goal: 'voiceLinesGoal' },
  { label: 'BTS', value: 'bts', goal: 'btsGoal' },
]
const COLUMNS = 'grid grid-cols-[minmax(0,1.5fr)_1.05fr_1.05fr_1.1fr_1fr_1.1fr_1.15fr_0.95fr_0.95fr_0.95fr] items-center gap-x-3 px-2 text-right tabular-nums'

const money = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const amount = (value: number, isMoney?: boolean) => (isMoney ? money(value) : value.toLocaleString('en-US', { maximumFractionDigits: 2 }))
const percent = (value: number, of: number) => (of > 0 ? (value / of) * 100 : null)
const sum = (rows: CommissionSnapshot[], key: Metric['value'] | Metric['goal'] | 'commission' | 'commissionOpportunity') => rows.reduce((total, row) => total + row[key], 0)

/** The bar stops at full; the percentage beside it keeps counting past 100. */
function Attainment({ value, large }: { value: number | null; large?: boolean }) {
  const color = value === null ? undefined : paceTextColor(value)
  return (
    <div className="flex items-center gap-1.5">
      <div className="h-[0.45em] min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--surface-3)]">
        {value !== null && <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(value, 100))}%`, backgroundColor: color }} />}
      </div>
      <span className={`flex-none font-bold ${large ? '' : 'text-[0.8em]'}`} style={{ color }}>{value === null ? '-' : `${Math.floor(value)}%`}</span>
    </div>
  )
}

function Cell({ value, goal, isMoney, showGoal }: { value: number; goal: number; isMoney?: boolean; showGoal: boolean }) {
  return (
    <div className="leading-[1.25]">
      <div className="font-semibold">{amount(value, isMoney)}</div>
      {showGoal && <div className="whitespace-nowrap text-[0.75em] text-[var(--text-secondary)]">{goal > 0 ? `of ${amount(goal, isMoney)}` : 'No goal'}</div>}
      <Attainment value={percent(value, goal)} />
    </div>
  )
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-display text-[34px] font-extrabold leading-none tabular-nums">{value}</div>
      <div className="mt-1.5 text-[14px] font-medium text-[var(--text-secondary)]">{label}</div>
    </div>
  )
}

export const CommissionSheet = forwardRef<HTMLDivElement, { rows: CommissionSnapshot[]; date: string; store: string }>(({ rows, date, store }, ref) => {
  const paid = sum(rows, 'commission')
  const opportunity = sum(rows, 'commissionOpportunity')
  const updated = rows.reduce((latest, row) => (row.updatedAt > latest ? row.updatedAt : latest), '')
  const rowHeight = Math.min(ROWS_HEIGHT / rows.length, 96)
  const fontSize = Math.min(16, rowHeight / 2.5)
  const open = (row: { commission: number; commissionOpportunity: number }) => money(Math.max(row.commissionOpportunity - row.commission, 0))
  const captured = percent(paid, opportunity)

  return (
    <div className="pointer-events-none fixed left-[-10000px] top-0" aria-hidden="true">
      <div ref={ref} className="eod-capture-light flex flex-col bg-[var(--surface)] px-11 pb-8 pt-10 text-[var(--text)]" style={{ width: WIDTH, height: HEIGHT }}>
        <div className="flex items-end justify-between gap-8">
          <div className="min-w-0 flex-1">
            <div className="font-display text-[34px] font-extrabold leading-none">Commissions</div>
            <div className="mt-2 truncate text-[17px] font-medium text-[var(--text-secondary)]">{store}</div>
            <div className="mt-0.5 text-[17px] font-medium text-[var(--text-secondary)]">
              {new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </div>
          </div>
          <div className="flex flex-none gap-9 text-right">
            <Total label="Paid" value={money(paid)} />
            <Total label="Opportunity" value={money(opportunity)} />
            <Total label="Captured" value={captured === null ? '-' : `${Math.floor(captured)}%`} />
          </div>
        </div>

        <div className={`${COLUMNS} mt-7 border-b-2 border-[var(--text)] pb-2 text-[13px] font-semibold text-[var(--text-secondary)]`}>
          <span className="text-left">Employee</span><span>Paid</span><span>Opportunity</span><span>Captured</span><span>Still open</span>
          {METRICS.map((metric) => <span key={metric.value}>{metric.label}</span>)}
        </div>
        {rows.map((row) => (
          <div key={row.id} className={`${COLUMNS} border-b border-[var(--border)]`} style={{ height: rowHeight, fontSize }}>
            <span className={`${rowHeight > 56 ? 'line-clamp-3' : 'line-clamp-2'} text-left text-[1.05em] font-bold leading-[1.15]`}>{row.employeeName || 'Unassigned'}</span>
            <span className="font-bold">{money(row.commission)}</span>
            <span>{money(row.commissionOpportunity)}</span>
            <Attainment large value={percent(row.commission, row.commissionOpportunity)} />
            <span>{open(row)}</span>
            {METRICS.map((metric) => <Cell key={metric.value} value={row[metric.value]} goal={row[metric.goal]} isMoney={metric.money} showGoal={rowHeight > 56} />)}
          </div>
        ))}
        <div className={`${COLUMNS} rounded-b-lg bg-[var(--surface-2)] py-2.5 text-[15px]`}>
          <span className="text-left font-display text-[17px] font-extrabold">Team</span>
          <span className="font-bold">{money(paid)}</span>
          <span>{money(opportunity)}</span>
          <Attainment large value={captured} />
          <span>{money(rows.reduce((total, row) => total + Math.max(row.commissionOpportunity - row.commission, 0), 0))}</span>
          {METRICS.map((metric) => {
            const divisor = metric.average ? rows.length : 1
            return <Cell key={metric.value} value={sum(rows, metric.value) / divisor} goal={sum(rows, metric.goal) / divisor} isMoney={metric.money} showGoal />
          })}
        </div>

        <div className="mt-auto flex justify-between text-[13px] font-medium text-[var(--text-secondary)]">
          <span>Luna Wireless. Bars show percent of goal reached. Team revenue and VAF are averages per person.</span>
          {updated && <span>Updated {new Date(updated).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>}
        </div>
      </div>
    </div>
  )
})
CommissionSheet.displayName = 'CommissionSheet'
