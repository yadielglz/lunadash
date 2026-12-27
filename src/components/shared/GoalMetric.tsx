import { GoalBar } from '../ui/ModulePrimitives'
import { formatDollars, formatNumber, formatPercent, type PerformanceRow } from '../../lib/performanceSheet'
import { paceTextColor } from '../../lib/pace'
import { cn } from '../../lib/utils'

type GoalMetricProps = {
  label: string
  value: number
  goal: number
  percent: number
  money?: boolean
  /** Rank for this metric across the district. */
  rank?: number
  className?: string
}

export function GoalMetric({ label, value, goal, percent, money = false, rank, className }: GoalMetricProps) {
  const format = money ? formatDollars : formatNumber
  const gap = goal - value

  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-[var(--text-secondary)]">{label}</span>
        {rank ? <span className="text-xs tabular-nums text-[var(--text-tertiary)]">#{rank}</span> : null}
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <span className="font-display text-2xl font-bold tabular-nums text-[var(--text)]">{format(value)}</span>
        <span className="text-base font-semibold tabular-nums" style={{ color: paceTextColor(percent) }}>{formatPercent(percent)}</span>
      </div>
      <GoalBar percent={percent} className="mt-2.5" />
      <div className="mt-1.5 flex justify-between gap-3 text-xs tabular-nums text-[var(--text-secondary)]">
        <span>Goal {format(goal)}</span>
        <span>{gap > 0 ? `${format(gap)} to go` : gap < 0 ? `${format(-gap)} over` : 'Goal met'}</span>
      </div>
    </div>
  )
}

type Ranks = { netRevenue?: number; accessory?: number; pp?: number }

/** Net revenue, accessories and PP side by side: the three numbers every store is scored on. */
export function CoreGoals({ row, ranks, className }: { row: PerformanceRow; ranks?: Ranks; className?: string }) {
  return (
    <div className={cn('grid gap-x-8 gap-y-6 sm:grid-cols-3', className)}>
      <GoalMetric label="Net revenue" value={row.netRevenue} goal={row.netRevenueGoal} percent={row.netRevenuePct} rank={ranks?.netRevenue} money />
      <GoalMetric label="Accessories" value={row.accessoryRevenue} goal={row.accessoryGoal} percent={row.accessoryPct} rank={ranks?.accessory} money />
      <GoalMetric label="Total PP" value={row.totalPp} goal={row.dortGoal} percent={row.ppPct} rank={ranks?.pp} />
    </div>
  )
}

/** Inline label/value facts, for numbers that have no goal. */
export function FactList({ facts, className }: { facts: [label: string, value: string][]; className?: string }) {
  return (
    <dl className={cn('flex flex-wrap gap-x-6 gap-y-2 text-sm', className)}>
      {facts.map(([label, value]) => (
        <div key={label} className="flex items-baseline gap-1.5">
          <dt className="text-[var(--text-secondary)]">{label}</dt>
          <dd className="font-semibold tabular-nums text-[var(--text)]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
