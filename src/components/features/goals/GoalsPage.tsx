import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BarChart3 } from 'lucide-react'
import { Select } from '../../ui/Input'
import { EmptyState, GoalBar, ModuleHeader, Panel } from '../../ui/ModulePrimitives'
import { useDisplayStore } from '../../../store/displayStore'
import { useGoalsStore, type Goal } from '../../../store/goalsStore'
import { useUiStore } from '../../../store/uiStore'
import { type PerformanceData, type PerformanceRow } from '../../../lib/performanceSheet'
import { fetchDashboardPerformanceData } from '../../../lib/dashboardSales'
import { dealerInfoForRow, getDealerInfo } from '../../../lib/dealers'
import { paceTextColor } from '../../../lib/pace'
import { normalizeStoreId } from '../../../lib/storeIds'

const SNAPSHOT_CATEGORY = 'Performance Snapshot'
const SNAPSHOT_PREFIX = 'source-snapshot:'
const dateKey = (date = new Date()) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-')
const todayKey = () => dateKey()

type SnapshotKind = 'money' | 'number' | 'percent'
type SnapshotMetricKey = 'netRevenue' | 'accessoryRevenue' | 'totalPp' | 'traffic' | 'vl' | 'bts' | 'hsi' | 'visa'
type SnapshotMetric = {
  key: SnapshotMetricKey
  label: string
  value: number
  goal: number
  kind: SnapshotKind
  color: string
}
type PastEoDRow = Record<SnapshotMetricKey, number> & {
  date: string
  storeId: string
  storeLabel: string
  nrGoal?: number
  accGoal?: number
  dortGoal?: number
  postConversion: number
}

function normalizeStoreCode(value: string) {
  return value.replace(/\D/g, '').trim()
}

function sourceRowForSelectedStore(data: PerformanceData | undefined, identifiers: string[], useTotal: boolean) {
  if (!data) return null
  if (useTotal) return data.total

  const candidates = new Set(
    identifiers
      .map(normalizeStoreCode)
      .filter(Boolean)
  )
  if (candidates.size === 0) return null

  return data.rows.find((row) => candidates.has(normalizeStoreCode(row.storeCode))) ?? null
}

function snapshotDescription(key: string) {
  return `${SNAPSHOT_PREFIX}${key}`
}

function snapshotKey(goal: Goal) {
  return goal.description.startsWith(SNAPSHOT_PREFIX)
    ? goal.description.slice(SNAPSHOT_PREFIX.length)
    : ''
}

function snapshotGoalForMetric(goals: Goal[], key: string, storeId?: string) {
  const normalizedStoreId = storeId ? normalizeStoreId(storeId) : ''
  return goals.find((goal) => (
    goal.category === SNAPSHOT_CATEGORY
    && snapshotKey(goal) === key
    && (!normalizedStoreId || normalizeStoreId(goal.storeId ?? '') === normalizedStoreId)
  ))
}

function labelForStoreId(storeId: string) {
  const dealer = getDealerInfo(storeId)
  if (dealer) return `${dealer.nickname} | ${dealer.location}`
  if (storeId === 'main') return 'All Stores'
  return storeId
}

function mtdFromDailyLog(log: Record<string, number>, key: string, excludeToday = false) {
  const month = key.slice(0, 7)
  return Object.entries(log).reduce((sum, [day, value]) => {
    if (!day.startsWith(month)) return sum
    if (excludeToday && day === key) return sum
    return sum + (Number(value) || 0)
  }, 0)
}

function formatMetric(value: number, kind: SnapshotKind) {
  const rounded = Math.round(value)
  if (kind === 'money') {
    return rounded.toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    })
  }
  if (kind === 'percent') {
    return `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`
  }
  return rounded.toLocaleString('en-US')
}

function metricsFromRow(row: PerformanceRow): SnapshotMetric[] {
  return [
    { key: 'netRevenue', label: 'Net Revenue', value: row.netRevenue, goal: row.netRevenueGoal, kind: 'money', color: '#16c60c' },
    { key: 'accessoryRevenue', label: 'Accessories', value: row.accessoryRevenue, goal: row.accessoryGoal, kind: 'money', color: '#00b7c3' },
    { key: 'totalPp', label: 'Total PP', value: row.totalPp, goal: row.dortGoal, kind: 'number', color: '#7c5ff5' },
    { key: 'traffic', label: 'Traffic', value: row.traffic, goal: 0, kind: 'number', color: '#f7b731' },
    { key: 'vl', label: 'Voice Lines', value: row.vl, goal: row.dortGoal * 0.5, kind: 'number', color: '#0f7ad8' },
    { key: 'bts', label: 'BTS', value: row.bts, goal: row.dortGoal * 0.4, kind: 'number', color: '#f7630c' },
    { key: 'hsi', label: 'HSI', value: row.hsi, goal: row.dortGoal * 0.1, kind: 'number', color: '#e3008c' },
    { key: 'visa', label: 'VISA', value: row.visa, goal: 0, kind: 'number', color: '#e74856' },
  ]
}

function MetricTable({ metrics, goals, storeId, today }: { metrics: SnapshotMetric[]; goals: Goal[]; storeId: string; today: string }) {
  return (
    <Panel flush>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-3 font-medium sm:px-5">Metric</th>
              <th className="px-4 py-3 text-right font-medium">Today</th>
              <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">Goal</th>
              <th className="w-[34%] px-4 py-3 font-medium">Progress</th>
              <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">Gap</th>
              <th className="px-4 py-3 text-right font-medium sm:px-5">Month</th>
            </tr>
          </thead>
          <tbody>
            {metrics.map((metric) => {
              const log = snapshotGoalForMetric(goals, metric.key, storeId)?.dailyLog ?? {}
              const actual = log[today] ?? metric.value
              const goal = Math.max(0, metric.goal)
              const percent = goal > 0 ? (actual / goal) * 100 : null
              const gap = actual - goal
              return (
                <tr key={metric.key} className="border-t border-[var(--border)]">
                  <th scope="row" className="px-4 py-3.5 font-medium text-[var(--text)] sm:px-5">{metric.label}</th>
                  <td className="px-4 py-3.5 text-right font-display text-lg font-bold text-[var(--text)]">{formatMetric(actual, metric.kind)}</td>
                  <td className="hidden px-4 py-3.5 text-right text-[var(--text-secondary)] sm:table-cell">{goal > 0 ? formatMetric(goal, metric.kind) : 'None'}</td>
                  <td className="px-4 py-3.5">
                    {percent === null ? <span className="text-[var(--text-tertiary)]">No goal set</span> : (
                      <div className="flex items-center gap-3">
                        <GoalBar percent={percent} className="hidden sm:block" />
                        <span className="w-14 shrink-0 text-right font-semibold tabular-nums" style={{ color: paceTextColor(percent) }}>{Math.round(percent)}%</span>
                      </div>
                    )}
                  </td>
                  <td className="hidden px-4 py-3.5 text-right text-[var(--text-secondary)] sm:table-cell">
                    {percent === null ? '' : gap >= 0 ? `${formatMetric(gap, metric.kind)} over` : `${formatMetric(-gap, metric.kind)} to go`}
                  </td>
                  <td className="px-4 py-3.5 text-right text-[var(--text-secondary)] sm:px-5">{formatMetric(mtdFromDailyLog(log, today), metric.kind)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

export function GoalsPage() {
  const { goals, addGoal, updateGoal, isLoaded } = useGoalsStore()
  const { storeId, dealerCode, accessRole } = useUiStore()
  const { storeNumber } = useDisplayStore()
  const [selectedStoreId, setSelectedStoreId] = useState(() => normalizeStoreId(storeId))
  const today = todayKey()
  const canChooseStore = accessRole === 'admin' || accessRole === 'district_manager'
  const canSaveGoals = canChooseStore || accessRole === 'manager'

  const sourceQuery = useQuery({
    queryKey: ['performance-snapshot-source'],
    queryFn: fetchDashboardPerformanceData,
    staleTime: 55_000,
    refetchInterval: 60_000,
  })

  useEffect(() => {
    if (!canChooseStore) setSelectedStoreId(normalizeStoreId(storeId))
  }, [canChooseStore, storeId])

  const storeOptions = useMemo(() => {
    const rows = sourceQuery.data?.rows ?? []
    return rows
      .map((row) => ({
        id: normalizeStoreId(row.storeCode),
        label: `${row.teamName || row.store} (${row.storeCode})`,
      }))
      .filter((option) => option.id)
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [sourceQuery.data?.rows])

  const snapshotScopeId = canChooseStore
    ? normalizeStoreId(selectedStoreId || storeId)
    : normalizeStoreId(storeId)
  const isMainDashboard = snapshotScopeId === 'main'

  useEffect(() => {
    if (!canChooseStore) return
    const current = normalizeStoreId(selectedStoreId)
    if (current === 'main' && accessRole === 'admin') return
    if (storeOptions.some((option) => option.id === current)) return

    if (normalizeStoreId(storeId) === 'main') {
      setSelectedStoreId(accessRole === 'admin' ? 'main' : storeOptions[0]?.id ?? '')
      return
    }
    setSelectedStoreId(normalizeStoreId(storeId))
  }, [accessRole, canChooseStore, selectedStoreId, storeId, storeOptions])

  const sourceRow = useMemo(() => (
    sourceRowForSelectedStore(sourceQuery.data, [dealerCode, storeNumber, snapshotScopeId], isMainDashboard)
  ), [dealerCode, isMainDashboard, snapshotScopeId, sourceQuery.data, storeNumber])

  const metrics = useMemo(() => sourceRow ? metricsFromRow(sourceRow) : [], [sourceRow])
  const scopedSnapshotGoals = useMemo(() => (
    goals.filter((goal) => (
      goal.category === SNAPSHOT_CATEGORY
      && normalizeStoreId(goal.storeId ?? '') === normalizeStoreId(snapshotScopeId)
    ))
  ), [goals, snapshotScopeId])
  const scopedSnapshotSignature = useMemo(() => (
    scopedSnapshotGoals
      .map((goal) => `${goal.id}:${snapshotKey(goal)}:${goal.current}:${goal.dailyTarget}`)
      .sort()
      .join('|')
  ), [scopedSnapshotGoals])

  const pastEoDRows = useMemo(() => {
    const allRows = new Set<string>()
    const snapshotGoals = goals.filter((g) => (
      g.category === SNAPSHOT_CATEGORY
      && snapshotKey(g)
      && (isMainDashboard
        ? normalizeStoreId(g.storeId ?? '') !== 'main'
        : normalizeStoreId(g.storeId ?? '') === normalizeStoreId(snapshotScopeId))
    ))

    snapshotGoals.forEach((g) => {
      Object.keys(g.dailyLog ?? {}).forEach((date) => {
        allRows.add(`${normalizeStoreId(g.storeId ?? '')}|${date}`)
      })
    })

    const sortedRows = Array.from(allRows).sort((a, b) => {
      const [storeA, dateA] = a.split('|')
      const [storeB, dateB] = b.split('|')
      if (dateA !== dateB) return dateB.localeCompare(dateA)
      return labelForStoreId(storeA).localeCompare(labelForStoreId(storeB))
    })

    return sortedRows.map((rowKey): PastEoDRow => {
      const [rowStoreId, date] = rowKey.split('|')
      const row: PastEoDRow = {
        date,
        storeId: rowStoreId,
        storeLabel: labelForStoreId(rowStoreId),
        netRevenue: 0,
        accessoryRevenue: 0,
        totalPp: 0,
        traffic: 0,
        vl: 0,
        bts: 0,
        hsi: 0,
        visa: 0,
        postConversion: 0,
      }
      metrics.forEach((m) => {
        const goal = snapshotGoalForMetric(goals, m.key, rowStoreId)
        row[m.key] = goal?.dailyLog?.[date] ?? 0
      })

      const nrGoalObj = snapshotGoalForMetric(goals, 'netRevenue', rowStoreId)
      const accGoalObj = snapshotGoalForMetric(goals, 'accessoryRevenue', rowStoreId)
      const dortGoalObj = snapshotGoalForMetric(goals, 'totalPp', rowStoreId)

      row.nrGoal = nrGoalObj?.dailyTarget
      row.accGoal = accGoalObj?.dailyTarget
      row.dortGoal = dortGoalObj?.dailyTarget
      row.postConversion = row.traffic ? Number(((row.totalPp / row.traffic) * 100).toFixed(1)) : 0

      return row
    })
  }, [goals, isMainDashboard, metrics, snapshotScopeId])

  useEffect(() => {
    // Only logins that may save goals keep the stored copy up to date.
    if (!canSaveGoals || !isLoaded || metrics.length === 0) return
    metrics.forEach((metric) => {
      const existingGoal = snapshotGoalForMetric(scopedSnapshotGoals, metric.key, snapshotScopeId)
      if (existingGoal) {
        const updates: Partial<Goal> = {}
        if (existingGoal.current !== metric.value) updates.current = metric.value
        if (existingGoal.dailyTarget !== metric.goal) updates.dailyTarget = metric.goal
        if (Object.keys(updates).length > 0) updateGoal(existingGoal.id, updates)
        return
      }
      addGoal({
        storeId: snapshotScopeId,
        title: metric.label,
        description: snapshotDescription(metric.key),
        category: SNAPSHOT_CATEGORY,
        target: 0,
        current: metric.value,
        unit: metric.kind === 'money' ? '$' : metric.kind === 'percent' ? '%' : '',
        deadline: new Date().toISOString(),
        color: metric.color,
        milestones: [],
        dailyTarget: metric.goal,
      })
    })
  }, [addGoal, canSaveGoals, isLoaded, metrics, scopedSnapshotGoals, scopedSnapshotSignature, snapshotScopeId, updateGoal])

  const sourceUpdated = sourceQuery.data?.updatedAt
    ? new Date(sourceQuery.data.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : ''
  const storeLabel = sourceRow
    ? isMainDashboard
      ? 'All Stores'
      : `${dealerInfoForRow(sourceRow).nickname} | ${dealerInfoForRow(sourceRow).location}`
    : 'No Source row matched'

  return (
    <div className="performance-suite goals-performance-page flex h-full flex-col overflow-hidden">
      <ModuleHeader
        title="Goals"
        meta={`${storeLabel}${sourceUpdated ? `, updated ${sourceUpdated}` : ''}`}
        actions={canChooseStore ? (
              <Select
                aria-label="Store"
                value={snapshotScopeId}
                onChange={(event) => setSelectedStoreId(normalizeStoreId(event.target.value))}
                className="w-full sm:w-64"
              >
                {accessRole === 'admin' && <option value="main">All Stores</option>}
                {storeOptions.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </Select>
            ) : undefined}
      />

      <div className="performance-content flex-1 overflow-y-auto px-4 pb-8 sm:px-5 lg:px-7">
        {sourceQuery.isLoading && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="shimmer h-96 rounded-xl md:col-span-2 xl:col-span-4" />
          </div>
        )}

        {!sourceQuery.isLoading && !sourceRow && (
          <EmptyState
            icon={<BarChart3 size={22} />}
            title="No results for this store"
            description="The selected store does not match a Source row. Check its store number or dealer code in Store Details."
          />
        )}

        {sourceRow && <MetricTable metrics={metrics} goals={goals} storeId={snapshotScopeId} today={today} />}

        {pastEoDRows.length > 0 && (
          <div className="mt-6">
            <h2 className="mb-3 text-lg font-semibold text-[var(--text)]">
              Past days
            </h2>
            <div className="overflow-hidden overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <table className="w-full whitespace-nowrap text-left text-sm">
                <thead className="border-b border-[var(--border)] text-xs text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    {isMainDashboard && <th className="px-4 py-3 font-medium">Store</th>}
                    <th className="px-4 py-3 text-right font-medium">Net Rev</th>
                    <th className="px-4 py-3 text-right font-medium">NR Goal</th>
                    <th className="px-4 py-3 text-right font-medium">Acc</th>
                    <th className="px-4 py-3 text-right font-medium">Acc Goal</th>
                    <th className="px-4 py-3 text-right font-medium">Total PP</th>
                    <th className="px-4 py-3 text-right font-medium">Traffic</th>
                    <th className="px-4 py-3 text-right font-medium">Post Conv</th>
                    <th className="px-4 py-3 text-right font-medium">DORT Goal</th>
                    <th className="px-4 py-3 text-right font-medium">VL</th>
                    <th className="px-4 py-3 text-right font-medium">BTS</th>
                    <th className="px-4 py-3 text-right font-medium">HSI</th>
                    <th className="px-4 py-3 text-right font-medium">VISA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-[var(--text)]">
                  {pastEoDRows.map((row) => (
                    <tr key={`${row.storeId}-${row.date}`} className="transition-colors hover:bg-[var(--reveal-bg)]">
                      <td className="px-4 py-3 font-medium">{new Date(row.date + 'T12:00:00Z').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</td>
                      {isMainDashboard && <td className="px-4 py-3 font-medium text-[var(--text-secondary)]">{row.storeLabel}</td>}
                      <td className="px-4 py-3 text-right tabular-nums">{formatMetric(row.netRevenue || 0, 'money')}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[var(--text-tertiary)]">{row.nrGoal ? formatMetric(row.nrGoal, 'money') : '-'}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatMetric(row.accessoryRevenue || 0, 'money')}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[var(--text-tertiary)]">{row.accGoal ? formatMetric(row.accGoal, 'money') : '-'}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatMetric(row.totalPp || 0, 'number')}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatMetric(row.traffic || 0, 'number')}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[var(--text-tertiary)]">{row.postConversion ? `${row.postConversion}%` : '-'}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[var(--text-tertiary)]">{row.dortGoal ? formatMetric(row.dortGoal, 'number') : '-'}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatMetric(row.vl || 0, 'number')}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatMetric(row.bts || 0, 'number')}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatMetric(row.hsi || 0, 'number')}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatMetric(row.visa || 0, 'number')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
