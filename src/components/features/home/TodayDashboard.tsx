import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Check, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { ModuleHeader, PageFrame, Panel, ToggleChip } from '../../ui/ModulePrimitives'
import { CoreGoals, FactList } from '../../shared/GoalMetric'
import { useUiStore, type Tab } from '../../../store/uiStore'
import { isAnnouncementActive, useDisplayStore } from '../../../store/displayStore'
import { useScheduleStore, type Employee, type Shift } from '../../../store/scheduleStore'
import { useTasksStore } from '../../../store/tasksStore'
import { useSyncStore } from '../../../store/syncStore'
import { formatNumber, formatPercent, type PerformanceData, type PerformanceRow } from '../../../lib/performanceSheet'
import { districtWins, overallScore, smartDailyBrief } from '../../../lib/districtInsights'
import { appointmentFilledRows, appointmentWeekForDate, fetchAppointmentTrackerData } from '../../../lib/appointments'
import { normalizeStoreId } from '../../../lib/storeIds'
import { fetchDashboardPerformanceData } from '../../../lib/dashboardSales'
import { canAccessTab } from '../../../lib/accessControl'
import { paceTextColor } from '../../../lib/pace'
import { localDateKey } from '../../../lib/utils'

const DASHBOARD_PREFS_KEY = 'luna-today-dashboard-sections'
const DASHBOARD_SECTIONS = [
  { id: 'brief', label: 'Daily brief' },
  { id: 'pulse', label: 'Results' },
  { id: 'attention', label: 'Appointments' },
  { id: 'wins', label: 'District leaders' },
  { id: 'coverage', label: 'On the floor' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'connectivity', label: 'Data status' },
] as const

type DashboardSectionId = typeof DASHBOARD_SECTIONS[number]['id']
type DashboardSectionPrefs = Record<DashboardSectionId, boolean>

const DEFAULT_DASHBOARD_PREFS = DASHBOARD_SECTIONS.reduce((prefs, section) => {
  prefs[section.id] = true
  return prefs
}, {} as DashboardSectionPrefs)

function loadDashboardPrefs(): DashboardSectionPrefs {
  try {
    const raw = window.localStorage.getItem(DASHBOARD_PREFS_KEY)
    if (!raw) return { ...DEFAULT_DASHBOARD_PREFS }
    return { ...DEFAULT_DASHBOARD_PREFS, ...JSON.parse(raw) }
  } catch {
    return { ...DEFAULT_DASHBOARD_PREFS }
  }
}

function normalizeStoreCode(value: string) {
  return value.replace(/\D/g, '').trim()
}

function toMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : 0
}

function formatClock(minutes: number, compact = false) {
  const date = new Date(2020, 0, 1, 0, minutes)
  if (compact) return date.toLocaleTimeString([], { hour: 'numeric' })
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function latestUpdate(values: Array<string | null>) {
  const times = values.flatMap((value) => {
    const time = value ? new Date(value).getTime() : NaN
    return Number.isNaN(time) ? [] : [time]
  })
  if (!times.length) return null
  return new Date(Math.max(...times)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function selectedPerformanceRow(data: PerformanceData | undefined, identifiers: string[], isMain: boolean) {
  if (!data) return null
  if (isMain) return data.total
  const candidates = new Set(identifiers.map(normalizeStoreCode).filter(Boolean))
  return data.rows.find((row) => candidates.has(normalizeStoreCode(row.storeCode))) ?? null
}

function PanelLink({ tab, children }: { tab: Tab; children: string }) {
  const { accessRole, setTab } = useUiStore()
  if (!canAccessTab(accessRole, tab)) return null
  return (
    <button
      type="button"
      onClick={() => setTab(tab)}
      className="-mr-2 inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-sm font-medium text-[var(--accent)] hover:bg-[var(--accent-light)]"
    >
      {children} <ArrowRight size={15} />
    </button>
  )
}

function PanelNote({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-[var(--text-secondary)]">{children}</p>
}

function ResultsPanel({ row, loading, failed }: { row: PerformanceRow | null; loading: boolean; failed: boolean }) {
  if (!row) {
    return (
      <Panel title="Results" action={<PanelLink tab="district">District</PanelLink>}>
        <PanelNote>
          {loading ? 'Loading results…' : failed ? 'Results could not load. They will retry on their own.' : 'No results are mapped to this store yet. Check its dealer code in Settings.'}
        </PanelNote>
      </Panel>
    )
  }

  const overall = overallScore(row)
  return (
    <Panel
      title={<>Results <span className="ml-1.5 tabular-nums" style={{ color: paceTextColor(overall) }}>{formatPercent(overall)}</span></>}
      detail="Average of the three goals below"
      action={<PanelLink tab="district">District</PanelLink>}
    >
      <CoreGoals row={row} />
      <FactList
        className="mt-5 border-t border-[var(--border)] pt-4"
        facts={[
          ['Traffic', formatNumber(row.traffic)],
          ['Post conversion', formatPercent(row.postConv)],
          ['VL', formatNumber(row.vl)],
          ['BTS', formatNumber(row.bts)],
          ['HSI', formatNumber(row.hsi)],
          ['VISA', formatNumber(row.visa)],
        ]}
      />
    </Panel>
  )
}

const PRIORITY_ORDER = { urgent: 0, important: 1, normal: 2 }

type StaffedShift = Shift & { employee: Employee }

/** Who is on, and when, against the hours of the day. */
function CoverageTimeline({ shifts }: { shifts: StaffedShift[] }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  const spans = shifts.map((shift) => {
    const start = toMinutes(shift.startTime)
    const end = toMinutes(shift.endTime)
    return { shift, start, end: end <= start ? end + 24 * 60 : end }
  })
  const first = Math.floor(Math.min(...spans.map((span) => span.start)) / 60) * 60
  const last = Math.ceil(Math.max(...spans.map((span) => span.end)) / 60) * 60
  const range = Math.max(last - first, 60)
  const position = (minutes: number) => ((minutes - first) / range) * 100
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const showNow = nowMinutes >= first && nowMinutes <= last
  const step = range > 9 * 60 ? 180 : 120
  const ticks = Array.from({ length: Math.floor(range / step) + 1 }, (_, index) => first + index * step)
    .filter((tick) => tick < last - 45)

  return (
    <div className="grid grid-cols-[minmax(6.5rem,auto)_minmax(0,1fr)] gap-x-4">
      <div />
      <div className="relative h-6 text-xs tabular-nums text-[var(--text-tertiary)]" aria-hidden="true">
        {ticks.map((tick) => <span key={tick} className="absolute whitespace-nowrap" style={{ left: `${position(tick)}%` }}>{formatClock(tick, true)}</span>)}
      </div>
      <div className="space-y-2">
        {spans.map(({ shift }) => (
          <div key={shift.id} className="flex h-9 items-center truncate text-sm font-medium text-[var(--text)]">{shift.employee.name}</div>
        ))}
      </div>
      <div className="relative space-y-2">
        {ticks.map((tick) => <span key={tick} aria-hidden="true" className="absolute inset-y-0 w-px bg-[var(--border)]" style={{ left: `${position(tick)}%` }} />)}
        {spans.map(({ shift, start, end }) => {
          const onNow = nowMinutes >= start && nowMinutes < end
          return (
            <div key={shift.id} className="relative h-9">
              <div
                className="absolute inset-y-0 flex items-center overflow-hidden whitespace-nowrap rounded-md px-2.5 text-xs font-medium tabular-nums"
                style={{
                  left: `${position(start)}%`,
                  width: `${position(end) - position(start)}%`,
                  background: onNow ? 'var(--accent)' : 'var(--surface-3)',
                  color: onNow ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                <span className="truncate">{formatClock(start)} to {formatClock(end)}</span>
              </div>
            </div>
          )
        })}
        {showNow && (
          <span className="pointer-events-none absolute -top-1 bottom-0 !mt-0 w-0.5 bg-[var(--text)]" style={{ left: `${position(nowMinutes)}%` }}>
            <span className="sr-only">Now {formatClock(nowMinutes)}</span>
          </span>
        )}
      </div>
    </div>
  )
}

function ChecklistPanel({ today }: { today: string }) {
  const { tasks, toggleTask } = useTasksStore()
  const accessRole = useUiStore((s) => s.accessRole)
  const canEdit = canAccessTab(accessRole, 'tasks')
  const order = { opening: 0, general: 1, closing: 2 }
  const open = tasks
    .filter((task) => task.completedDate !== today)
    .sort((a, b) => order[a.category] - order[b.category] || a.sortOrder - b.sortOrder)
  const done = tasks.length - open.length

  return (
    <Panel
      title="Checklist"
      detail={tasks.length ? `${done} of ${tasks.length} done` : undefined}
      action={<PanelLink tab="tasks">Open</PanelLink>}
      flush
    >
      <div className="px-2 pb-3 sm:px-3">
        {tasks.length === 0 && <div className="px-2"><PanelNote>No tasks yet. Add opening and closing duties to track them here.</PanelNote></div>}
        {tasks.length > 0 && open.length === 0 && <div className="px-2"><PanelNote>Everything is done for today.</PanelNote></div>}
        {open.slice(0, 6).map((task) => (
          <button
            key={task.id}
            type="button"
            role="checkbox"
            aria-checked="false"
            disabled={!canEdit}
            onClick={() => toggleTask(task.id)}
            className="group flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm text-[var(--text)] enabled:hover:bg-[var(--reveal-bg)]"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 border-[var(--border-strong)] text-[var(--accent)] group-enabled:group-hover:border-[var(--accent)]">
              <Check size={13} strokeWidth={3} className="opacity-0 group-enabled:group-hover:opacity-60" />
            </span>
            <span className="min-w-0 flex-1 truncate">{task.title}</span>
            <span className="text-xs capitalize text-[var(--text-tertiary)]">{task.category}</span>
          </button>
        ))}
        {open.length > 6 && <p className="px-2 pt-2 text-xs text-[var(--text-secondary)]">{open.length - 6} more in the full checklist</p>}
      </div>
    </Panel>
  )
}

export function TodayDashboard() {
  const { accessRole, dealerCode, storeId } = useUiStore()
  const { storeNumber, announcements } = useDisplayStore()
  const { employees, shifts } = useScheduleStore()
  const { tasks } = useTasksStore()
  const syncEntries = useSyncStore((s) => s.entries)
  const [customizing, setCustomizing] = useState(false)
  const [sectionPrefs, setSectionPrefs] = useState<DashboardSectionPrefs>(() => loadDashboardPrefs())

  const today = localDateKey()
  const week = appointmentWeekForDate(today)
  const isMain = normalizeStoreId(storeId) === 'main'

  const performanceQuery = useQuery({
    queryKey: ['dashboard-performance', storeId, dealerCode],
    queryFn: fetchDashboardPerformanceData,
    staleTime: 60_000,
  })

  const appointmentsQuery = useQuery({
    queryKey: ['today-appointments', dealerCode],
    queryFn: () => fetchAppointmentTrackerData(dealerCode),
    enabled: Boolean(dealerCode) && !isMain,
    staleTime: 5 * 60_000,
  })

  const performanceRow = useMemo(() => (
    selectedPerformanceRow(performanceQuery.data, [dealerCode, storeNumber, storeId], isMain)
  ), [dealerCode, isMain, performanceQuery.data, storeId, storeNumber])

  const activeAnnouncements = useMemo(() => (
    announcements
      .filter((announcement) => isAnnouncementActive(announcement))
      .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
  ), [announcements])

  const todayShifts = useMemo(() => {
    const employeesById = new Map(employees.map((employee) => [employee.id, employee]))
    return shifts
      .flatMap((shift): StaffedShift[] => {
        const employee = employeesById.get(shift.employeeId)
        return shift.date === today && employee ? [{ ...shift, employee }] : []
      })
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  }, [employees, shifts, today])

  const openTaskCount = tasks.filter((task) => task.completedDate !== today).length
  const appointments = appointmentFilledRows(appointmentsQuery.data ?? null, week)
  const brief = smartDailyBrief({
    data: performanceQuery.data,
    row: performanceRow,
    identifiers: [dealerCode, storeNumber, storeId],
    shiftCount: todayShifts.length,
    openTaskCount,
    appointmentRows: appointments.length,
  })
  const briefText = isMain || !performanceRow
    ? null
    : brief.focusLabel ? `${brief.headline} ${brief.focusValue >= 100 ? 'Every core goal is met.' : brief.lines[0]}` : 'No sales activity yet today.'
  const wins = districtWins(performanceQuery.data)
  const syncEntriesList = Object.values(syncEntries)
  const syncFailed = syncEntriesList.some((entry) => entry.state === 'error')
  const syncSaving = syncEntriesList.some((entry) => entry.state === 'saving')
  const syncedAt = latestUpdate(syncEntriesList.map((entry) => entry.updatedAt))

  useEffect(() => {
    window.localStorage.setItem(DASHBOARD_PREFS_KEY, JSON.stringify(sectionPrefs))
  }, [sectionPrefs])

  const toggleSection = (sectionId: DashboardSectionId) => {
    setSectionPrefs((current) => ({ ...current, [sectionId]: !current[sectionId] }))
  }

  return (
    <PageFrame width="wide">
      <ModuleHeader
        title={new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
        description={sectionPrefs.brief ? briefText : undefined}
        actions={
          <Button
            size="sm"
            variant="secondary"
            aria-expanded={customizing}
            icon={<SlidersHorizontal size={15} />}
            onClick={() => setCustomizing((value) => !value)}
          >
            {customizing ? 'Done' : 'Customize'}
          </Button>
        }
      >
        {customizing && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sections shown on Today">
            {DASHBOARD_SECTIONS.map((section) => (
              <ToggleChip key={section.id} active={sectionPrefs[section.id]} onClick={() => toggleSection(section.id)}>
                {sectionPrefs[section.id] && <Check size={14} />}
                {section.label}
              </ToggleChip>
            ))}
            <Button size="xs" variant="ghost" icon={<RotateCcw size={14} />} onClick={() => setSectionPrefs({ ...DEFAULT_DASHBOARD_PREFS })}>
              Show all
            </Button>
          </div>
        )}
      </ModuleHeader>

      <div className="grid gap-4 px-4 sm:px-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(19rem,1fr)] lg:gap-5 lg:px-7">
        <div className="min-w-0 space-y-4 lg:space-y-5">
          {sectionPrefs.announcements && activeAnnouncements.slice(0, 3).map((announcement) => (
            <div
              key={announcement.id}
              className={`rounded-xl border px-4 py-3 text-sm text-[var(--text)] sm:px-5 ${
                announcement.priority === 'urgent' ? 'status-danger-chip' : announcement.priority === 'important' ? 'status-warning-surface' : 'border-[var(--border)] bg-[var(--surface)]'
              }`}
            >
              {announcement.priority !== 'normal' && <strong className="mr-2 capitalize">{announcement.priority}</strong>}
              {announcement.text}
            </div>
          ))}

          {sectionPrefs.pulse && <ResultsPanel row={performanceRow} loading={performanceQuery.isLoading} failed={performanceQuery.isError} />}

          {sectionPrefs.coverage && (
            <Panel
              title="On the floor"
              detail={todayShifts.length ? `${todayShifts.length} shift${todayShifts.length === 1 ? '' : 's'} today` : undefined}
              action={<PanelLink tab="schedule">Schedule</PanelLink>}
            >
              {todayShifts.length ? <CoverageTimeline shifts={todayShifts} /> : <PanelNote>No one is scheduled today.</PanelNote>}
            </Panel>
          )}

          {sectionPrefs.attention && !isMain && canAccessTab(accessRole, 'appointments') && (
            <Panel title="Appointments" detail={`${week} of the tracker`} action={<PanelLink tab="appointments">Tracker</PanelLink>}>
              {appointmentsQuery.isLoading ? <PanelNote>Checking the tracker…</PanelNote>
                : appointmentsQuery.isError ? <PanelNote>The appointment tracker could not load.</PanelNote>
                  : appointments.length === 0 ? <PanelNote>Nothing booked for this week.</PanelNote>
                    : (
                      <ul className="-mt-1 divide-y divide-[var(--border)]">
                        {appointments.slice(0, 5).map((row, index) => (
                          <li key={`${row.customerName}-${index}`} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-[var(--text)]">{row.customerName || 'Customer'}</span>
                              <span className="block truncate text-xs text-[var(--text-secondary)]">{[row.employeeName, row.selling].filter(Boolean).join(', ')}</span>
                            </span>
                            <span className="flex shrink-0 items-center gap-3 text-xs tabular-nums text-[var(--text-secondary)]">
                              {row.appointmentDate}
                              {row.outcome && <Badge size="xs">{row.outcome}</Badge>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
            </Panel>
          )}
        </div>

        <aside className="min-w-0 space-y-4 lg:space-y-5">
          {sectionPrefs.checklist && <ChecklistPanel today={today} />}

          {sectionPrefs.wins && (
            <Panel title="District leaders" action={<PanelLink tab="district">Ranking</PanelLink>}>
              {wins.length === 0 ? <PanelNote>No sales activity yet.</PanelNote> : (
                <ul className="-mt-1 divide-y divide-[var(--border)]">
                  {wins.map((win) => (
                    <li key={win.id} className="py-2.5 text-sm">
                      <div className="font-medium text-[var(--text)]">{win.label}</div>
                      <div className="text-xs text-[var(--text-secondary)]">{win.detail}</div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          {sectionPrefs.connectivity && (
            <p className="px-1 text-xs text-[var(--text-secondary)]" role="status">
              {performanceQuery.isError ? 'Results feed is unavailable. ' : performanceQuery.data ? 'Results feed is live. ' : 'Connecting to the results feed. '}
              {syncFailed ? 'Some changes did not save; see Sync status in Settings.' : syncSaving ? 'Saving changes…' : syncedAt ? `Last saved ${syncedAt}.` : ''}
            </p>
          )}
        </aside>
      </div>
    </PageFrame>
  )
}
