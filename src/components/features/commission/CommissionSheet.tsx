import { forwardRef } from 'react'
import { paceTextColor } from '../../../lib/pace'
import type { CommissionSnapshot } from '../../../store/commissionSnapshotStore'

// 11 x 8.5 inches at 96 px per inch. Rendered at LETTER_PIXEL_RATIO it prints at 300 dpi.
const WIDTH = 1056
const HEIGHT = 816
export const LETTER_PIXEL_RATIO = 3.125
const ROWS_HEIGHT = 500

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
const COLUMNS = 'grid grid-cols-[minmax(0,1.75fr)_1.1fr_1.1fr_0.8fr_1.1fr_1.1fr_1.1fr_0.95fr_0.95fr_0.7fr] items-center gap-x-3 px-2 text-right tabular-nums'

const money = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const amount = (value: number, isMoney?: boolean) => (isMoney ? money(value) : value.toLocaleString('en-US', { maximumFractionDigits: 2 }))
const percent = (value: number, of: number) => (of > 0 ? (value / of) * 100 : null)
const sum = (rows: CommissionSnapshot[], key: Metric['value'] | Metric['goal'] | 'commission' | 'commissionOpportunity') => rows.reduce((total, row) => total + row[key], 0)

function Share({ value }: { value: number | null }) {
  return value === null
    ? <span className="text-[var(--text-secondary)]">-</span>
    : <span className="font-bold" style={{ color: paceTextColor(value) }}>{Math.floor(value)}%</span>
}

function Cell({ value, goal, isMoney, note }: { value: number; goal: number; isMoney?: boolean; note?: string }) {
  return (
    <div className="leading-[1.25]">
      <div className="font-semibold">{amount(value, isMoney)}</div>
      <div className="text-[0.8em]">
        {note && <span className="text-[var(--text-secondary)]">{note} </span>}
        <Share value={percent(value, goal)} />
      </div>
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
            <Share value={percent(row.commission, row.commissionOpportunity)} />
            <span>{open(row)}</span>
            {METRICS.map((metric) => <Cell key={metric.value} value={row[metric.value]} goal={row[metric.goal]} isMoney={metric.money} />)}
          </div>
        ))}
        <div className={`${COLUMNS} rounded-b-lg bg-[var(--surface-2)] py-2.5 text-[15px]`}>
          <span className="text-left font-display text-[17px] font-extrabold">Team</span>
          <span className="font-bold">{money(paid)}</span>
          <span>{money(opportunity)}</span>
          <Share value={captured} />
          <span>{money(rows.reduce((total, row) => total + Math.max(row.commissionOpportunity - row.commission, 0), 0))}</span>
          {METRICS.map((metric) => {
            const divisor = metric.average ? rows.length : 1
            return <Cell key={metric.value} value={sum(rows, metric.value) / divisor} goal={sum(rows, metric.goal) / divisor} isMoney={metric.money} note={metric.average ? 'avg' : undefined} />
          })}
        </div>

        <div className="mt-auto flex justify-between text-[13px] font-medium text-[var(--text-secondary)]">
          <span>Luna Wireless. Percentages under each result are percent of goal.</span>
          {updated && <span>Updated {new Date(updated).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>}
        </div>
      </div>
    </div>
  )
})
CommissionSheet.displayName = 'CommissionSheet'
