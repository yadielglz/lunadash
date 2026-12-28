import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, ArrowDown, ArrowUp, Camera, Check, CheckCircle2, ChevronRight, Clock, Copy, LocateFixed, MessageSquarePlus, RefreshCw, RotateCcw, Search, Trash2, X } from 'lucide-react'
import { Button } from '../../ui/Button'
import { Input, Select, Textarea } from '../../ui/Input'
import { Modal } from '../../ui/Modal'
import { GoalBar, InlineNotice, ModuleHeader, Panel, SegmentedControl, ToggleChip } from '../../ui/ModulePrimitives'
import { CoreGoals, FactList, GoalMetric } from '../../shared/GoalMetric'
import { paceTextColor } from '../../../lib/pace'
import { useUiStore } from '../../../store/uiStore'
import { useDistrictCoachingStore } from '../../../store/districtCoachingStore'
import { normalizeStoreId } from '../../../lib/storeIds'
import {
  formatDollars,
  formatMoney,
  formatNumber,
  formatPercent,
  PerformanceData,
  PerformanceRow,
} from '../../../lib/performanceSheet'
import { dealerInfoForRow } from '../../../lib/dealers'
import { copyDistrictEodToClipboard, copyEodToClipboard, districtEodCopyContent, eodCopyContent } from '../../../lib/eodCopy'
import { fetchDashboardPerformanceData } from '../../../lib/dashboardSales'
import { renderImage, type ShareImage } from '../../../lib/shareImage'
import { ImagePreview } from '../../shared/ImagePreview'
import { DistrictEodSheet, StoreEodSheet } from './EodImages'
import { useEodSettingsStore } from '../../../store/eodSettingsStore'

type SortKey = 'overallScore' | 'goalGapScore' | 'netRevenue' | 'netRevenuePct' | 'accessoryRevenue' | 'accessoryPct' | 'totalPp' | 'ppPct' | 'traffic'
type OptionalColumn = 'traffic' | 'postConv' | 'goals' | 'products'
type ViewMode = 'today' | 'ranking' | 'compare'
type SmartFilter = 'all' | 'behind' | 'overGoal' | 'top5' | 'needsAcc' | 'lowPp' | 'highTraffic'
type RankedRow = PerformanceRow & {
  overallScore: number
  goalGapScore: number
  goalGapLabel: string
  overallRank: number
  netRevenueRank: number
  accessoryRank: number
  ppRank: number
  movement: number | null
}

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'overallScore', label: 'overall' },
  { key: 'goalGapScore', label: 'goal gap' },
  { key: 'netRevenue', label: 'Net Rev' },
  { key: 'netRevenuePct', label: 'NR %' },
  { key: 'accessoryRevenue', label: 'ACC' },
  { key: 'accessoryPct', label: 'ACC %' },
  { key: 'totalPp', label: 'PP' },
  { key: 'ppPct', label: 'PP %' },
  { key: 'traffic', label: 'Traffic' },
]

const SHEET_REFRESH_MS = 60_000
const MAIN_STORE_ID = 'main'
const SORT_STORAGE_KEY = 'lunadash-performance-sort'
const COLUMN_STORAGE_KEY = 'lunadash-performance-columns'
const RANK_SNAPSHOT_KEY = 'lunadash-performance-rank-snapshot'
const DEFAULT_COLUMNS: Record<OptionalColumn, boolean> = {
  traffic: true,
  postConv: true,
  goals: true,
  products: true,
}

function readStoredSort() {
  if (typeof window === 'undefined') return null
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SORT_STORAGE_KEY) || 'null')
    if (!parsed || !SORT_OPTIONS.some((option) => option.key === parsed.sortKey)) return null
    return {
      sortKey: parsed.sortKey as SortKey,
      direction: parsed.direction === 'asc' ? 'asc' as const : 'desc' as const,
    }
  } catch {
    return null
  }
}

function readStoredColumns() {
  if (typeof window === 'undefined') return DEFAULT_COLUMNS
  try {
    const parsed = JSON.parse(window.localStorage.getItem(COLUMN_STORAGE_KEY) || 'null')
    return { ...DEFAULT_COLUMNS, ...(parsed ?? {}) }
  } catch {
    return DEFAULT_COLUMNS
  }
}

function readStoredRankSnapshot() {
  if (typeof window === 'undefined') return new Map<string, number>()
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RANK_SNAPSHOT_KEY) || '{}')
    return new Map<string, number>(Object.entries(parsed).map(([store, rank]) => [store, Number(rank)]))
  } catch {
    return new Map<string, number>()
  }
}

function rankRows(rows: PerformanceRow[], previousRanks = new Map<string, number>()): RankedRow[] {
  const rankBy = (valueFor: (row: PerformanceRow) => number) => {
    const ranks = new Map<string, number>()
    const sorted = [...rows].sort((a, b) => valueFor(b) - valueFor(a))
    sorted.forEach((row, index) => ranks.set(row.store, index + 1))
    return ranks
  }

  const overallScore = (row: PerformanceRow) => (row.netRevenuePct + row.accessoryPct + row.ppPct) / 3
  const goalGapScore = (row: PerformanceRow) => (
    Math.max(100 - row.netRevenuePct, 0)
    + Math.max(100 - row.accessoryPct, 0)
    + Math.max(100 - row.ppPct, 0)
  ) / 3
  const goalGapLabel = (row: PerformanceRow) => {
    const gaps = [
      Math.max(row.netRevenueGoal - row.netRevenue, 0),
      Math.max(row.accessoryGoal - row.accessoryRevenue, 0),
      Math.max(row.dortGoal - row.totalPp, 0),
    ]
    if (gaps.every((gap) => gap === 0)) return 'No gaps'
    return `${formatMoney(gaps[0])} NR · ${formatMoney(gaps[1])} ACC · ${formatNumber(gaps[2])} PP`
  }
  const overallRanks = rankBy(overallScore)
  const netRevenueRanks = rankBy((row) => row.netRevenue)
  const accessoryRanks = rankBy((row) => row.accessoryRevenue)
  const ppRanks = rankBy((row) => row.totalPp)

  return rows.map((row) => ({
    ...row,
    overallScore: overallScore(row),
    goalGapScore: goalGapScore(row),
    goalGapLabel: goalGapLabel(row),
    overallRank: overallRanks.get(row.store) ?? 0,
    netRevenueRank: netRevenueRanks.get(row.store) ?? 0,
    accessoryRank: accessoryRanks.get(row.store) ?? 0,
    ppRank: ppRanks.get(row.store) ?? 0,
    movement: previousRanks.has(row.store) ? (previousRanks.get(row.store) ?? 0) - (overallRanks.get(row.store) ?? 0) : null,
  }))
}

function Movement({ value }: { value: number | null }) {
  if (!value) return null
  const up = value > 0
  return (
    <span className={`inline-flex items-center text-xs font-medium tabular-nums ${up ? 'text-[var(--status-good-text)]' : 'text-[var(--status-danger-text)]'}`}>
      {up ? <ArrowUp size={12} aria-label="Up" /> : <ArrowDown size={12} aria-label="Down" />}
      {Math.abs(value)}
    </span>
  )
}

function Percent({ value, className = '' }: { value: number; className?: string }) {
  return <span className={`font-semibold tabular-nums ${className}`} style={{ color: paceTextColor(value) }}>{formatPercent(value)}</span>
}

/** Value over a goal bar, for one metric in the ranking table. */
function ScoreCell({ value, goal, percent, rank }: { value: string; goal?: string; percent: number; rank: number }) {
  return (
    <div className="min-w-[9rem]">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium text-[var(--text)]">{value}</span>
        <Percent value={percent} />
      </div>
      <GoalBar percent={percent} className="my-1.5 h-1.5" />
      <div className="flex justify-between text-xs text-[var(--text-tertiary)]">
        <span>{goal ? `Goal ${goal}` : ''}</span>
        <span>#{rank}</span>
      </div>
    </div>
  )
}

function CompareBox({ checked, name, onToggle }: { checked: boolean; name: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={`Compare ${name}`}
      title="Compare"
      onClick={(event) => {
        event.stopPropagation()
        onToggle()
      }}
      onKeyDown={(event) => event.stopPropagation()}
      className="-m-2 flex h-9 w-9 items-center justify-center"
    >
      <span className={`flex h-5 w-5 items-center justify-center rounded border-2 ${checked ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]' : 'border-[var(--border-strong)]'}`}>
        {checked && <Check size={13} strokeWidth={3} />}
      </span>
    </button>
  )
}

function SortHeader({ sort, label, align = 'left', sortKey, direction, setSort }: {
  sort: SortKey
  label: string
  align?: 'left' | 'right'
  sortKey: SortKey
  direction: 'asc' | 'desc'
  setSort: (key: SortKey) => void
}) {
  const active = sortKey === sort
  return (
    <th className={`px-3 py-1 font-medium ${align === 'right' ? 'text-right' : ''}`} aria-sort={active ? (direction === 'desc' ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => setSort(sort)} className={`inline-flex h-8 items-center gap-1 rounded hover:text-[var(--text)] ${active ? 'font-semibold text-[var(--text)]' : ''}`}>
        {label}
        {active && (direction === 'desc' ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
      </button>
    </th>
  )
}

const COMPARE_ROWS: { label: string; render: (row: RankedRow) => ReactNode }[] = [
  { label: 'Overall', render: (row) => <Percent value={row.overallScore} /> },
  { label: 'Net revenue', render: (row) => <>{formatDollars(row.netRevenue)} <Percent value={row.netRevenuePct} className="ml-1.5" /></> },
  { label: 'Accessories', render: (row) => <>{formatDollars(row.accessoryRevenue)} <Percent value={row.accessoryPct} className="ml-1.5" /></> },
  { label: 'Total PP', render: (row) => <>{formatNumber(row.totalPp)} <Percent value={row.ppPct} className="ml-1.5" /></> },
  { label: 'Traffic', render: (row) => formatNumber(row.traffic) },
  { label: 'Post conversion', render: (row) => formatPercent(row.postConv) },
]

function SkeletonDashboard() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading district results">
      <div className="shimmer h-44 rounded-xl" />
      <div className="shimmer h-[28rem] rounded-xl" />
    </div>
  )
}

const FILTERS: { key: SmartFilter; label: string }[] = [
  { key: 'all', label: 'All stores' },
  { key: 'behind', label: 'Behind goal' },
  { key: 'overGoal', label: 'Every goal met' },
  { key: 'top5', label: 'Top 5' },
  { key: 'needsAcc', label: 'ACC under 80%' },
  { key: 'lowPp', label: 'PP under 80%' },
  { key: 'highTraffic', label: 'High traffic' },
]

const COLUMN_OPTIONS: { key: OptionalColumn; label: string }[] = [
  { key: 'goals', label: 'Goals' },
  { key: 'traffic', label: 'Traffic' },
  { key: 'postConv', label: 'Post conversion' },
  { key: 'products', label: 'Products' },
]

function StoreDetailDrawer({
  row,
  updated,
  storeCount,
  districtAverage,
  onClose,
}: {
  row: RankedRow | null
  updated: string
  storeCount: number
  districtAverage: { netRevenuePct: number; accessoryPct: number; ppPct: number; overallScore: number } | null
  onClose: () => void
}) {
  const captureRef = useRef<HTMLDivElement | null>(null)
  const copyFormat = useEodSettingsStore((state) => state.copyFormat)
  const [capturing, setCapturing] = useState(false)
  const [capturePreview, setCapturePreview] = useState<ShareImage | null>(null)
  const [captureError, setCaptureError] = useState('')
  const [copyPreview, setCopyPreview] = useState('')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const [drawerScrolled, setDrawerScrolled] = useState(false)
  const [noteText, setNoteText] = useState('')
  const notes = useDistrictCoachingStore((s) => s.notes)
  const addNote = useDistrictCoachingStore((s) => s.addNote)
  const setNoteStatus = useDistrictCoachingStore((s) => s.setNoteStatus)
  const removeNote = useDistrictCoachingStore((s) => s.removeNote)
  const dealer = row ? dealerInfoForRow(row) : null
  const metrics = row ? [
    ['NR', row.netRevenuePct],
    ['ACC', row.accessoryPct],
    ['PP', row.ppPct],
  ] as const : []
  const strongest = metrics.length ? [...metrics].sort((a, b) => b[1] - a[1])[0] : null
  const weakest = metrics.length ? [...metrics].sort((a, b) => a[1] - b[1])[0] : null
  const captureTitle = dealer ? `${dealer.nickname} Numbers` : 'Store Numbers'
  const storeNotes = row
    ? notes.filter((note) => normalizeStoreId(note.storeId) === normalizeStoreId(row.storeCode))
    : []
  const openNotes = storeNotes.filter((note) => note.status === 'open')

  useEffect(() => {
    setDrawerScrolled(false)
    setCapturePreview(null)
    setCaptureError('')
    setCopyPreview('')
  }, [row?.store])

  const saveNote = () => {
    if (!row || !noteText.trim()) return
    addNote(row.storeCode, noteText)
    setNoteText('')
  }

  const copyEod = async () => {
    if (!row) return

    try {
      await copyEodToClipboard(row, copyFormat)
      setCopyState('copied')
    } catch {
      setCopyState('error')
      setCopyPreview(eodCopyContent(row, copyFormat).plainText)
    } finally {
      window.setTimeout(() => setCopyState('idle'), 1800)
    }
  }

  const handleCapture = async () => {
    if (!captureRef.current || !row || capturing) return
    setCapturing(true)
    setCaptureError('')
    try {
      const fileName = `${row.storeCode}-${captureTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
      setCapturePreview(await renderImage(captureRef.current, fileName))
    } catch {
      setCaptureError('Could not create the store image. Try again.')
    } finally {
      setCapturing(false)
    }
  }

  return createPortal(
    <div className={`store-detail-layer fixed inset-0 z-[190] ${row ? 'pointer-events-auto' : 'pointer-events-none'}`}>
      <button
        aria-label="Close store details"
        className={`absolute inset-0 bg-black/35 transition-opacity ${row ? 'opacity-100' : 'opacity-0'}`}
        onClick={onClose}
        tabIndex={-1}
      />
      <aside
        className={`store-detail-drawer absolute right-0 flex w-full max-w-[520px] flex-col border-l border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-modal)] transition-transform duration-200 ${drawerScrolled ? 'store-detail-drawer-scrolled' : ''} ${row ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {row && (
          <>
            <StoreEodSheet ref={captureRef} row={row} storeCount={storeCount} updated={updated} />
            <div className="store-detail-header flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
              <div className="store-detail-header-copy min-w-0">
                <div className="store-detail-title truncate text-base font-semibold text-[var(--text)]">{captureTitle}</div>
                <div className="store-detail-subtitle mt-1 flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]">
                  <Clock size={12} />
                  Source refreshed {updated || 'just now'}
                </div>
              </div>
              <div className="store-detail-header-actions flex items-center gap-1" data-capture-exclude="true">
                <Button
                  size="sm"
                  variant="secondary"
                  className="min-h-11 whitespace-nowrap"
                  icon={copyState === 'copied' ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                  onClick={copyEod}
                  aria-label="Copy EOD"
                  title={copyState === 'copied' ? 'Copied EOD' : copyState === 'error' ? 'Could not copy EOD' : 'Copy EOD'}
                >
                  {copyState === 'copied' ? 'Copied' : 'Copy EOD'}
                </Button>
                <Button size="sm" variant="secondary" className="min-h-11" icon={<Camera size={14} />} onClick={handleCapture} loading={capturing} aria-label="Store numbers image">
                  Image
                </Button>
                <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close store details">
                  <X size={16} />
                </Button>
              </div>
            </div>
            {captureError && (
              <InlineNotice tone="danger" title="Store numbers image">{captureError}</InlineNotice>
            )}
            <div
              className="store-detail-content min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain bg-[var(--surface)] p-5"
              data-capture-scroll="true"
              onScroll={(event) => setDrawerScrolled(event.currentTarget.scrollTop > 24)}
            >
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-sm text-[var(--text-secondary)]">{dealer?.location}, {row.storeCode}</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold tabular-nums text-[var(--text)]">#{row.overallRank}</span>
                <Percent value={row.overallScore} className="text-lg" />
                <Movement value={row.movement} />
              </div>
            </div>
            {districtAverage && (
              <div className="text-right text-xs tabular-nums text-[var(--text-secondary)]">
                District average {formatPercent(districtAverage.overallScore)}
                {strongest && weakest && <div className="mt-1">Best {strongest[0]}, weakest {weakest[0]}</div>}
              </div>
            )}
          </div>

          <div className="space-y-5 border-t border-[var(--border)] pt-5">
            <GoalMetric label="Net revenue" value={row.netRevenue} goal={row.netRevenueGoal} percent={row.netRevenuePct} rank={row.netRevenueRank} money />
            <GoalMetric label="Accessories" value={row.accessoryRevenue} goal={row.accessoryGoal} percent={row.accessoryPct} rank={row.accessoryRank} money />
            <GoalMetric label="Total PP" value={row.totalPp} goal={row.dortGoal} percent={row.ppPct} rank={row.ppRank} />
          </div>

          <FactList
            className="border-t border-[var(--border)] pt-4"
            facts={[
              ['Traffic', formatNumber(row.traffic)],
              ['Post conversion', formatPercent(row.postConv)],
              ['VL', formatNumber(row.vl)],
              ['BTS', formatNumber(row.bts)],
              ['HSI', formatNumber(row.hsi)],
              ['VISA', formatNumber(row.visa)],
            ]}
          />

          <div className="border-t border-[var(--border)] pt-4">
            <div>
              <h3 className="mb-3 text-base font-bold text-[var(--text)]">
                Coaching notes{openNotes.length > 0 && <span className="ml-2 text-sm font-medium text-[var(--text-secondary)]">{openNotes.length} open</span>}
              </h3>
              <div className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <Textarea
                    label="Next action"
                    rows={2}
                    value={noteText}
                    onChange={(event) => setNoteText(event.target.value)}
                    placeholder="What should this store work on?"
                  />
                  <Button size="sm" variant="primary" icon={<MessageSquarePlus size={13} />} onClick={saveNote} disabled={!noteText.trim()}>
                    Add note
                  </Button>
                </div>

                {storeNotes.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)]">No notes for this store yet.</p>
                ) : (
                  <div className="space-y-2">
                    {storeNotes.map((note) => (
                      <div key={note.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className={`text-sm ${note.status === 'resolved' ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text)]'}`}>{note.text}</div>
                            <div className="mt-1 text-2xs font-medium first-letter:uppercase text-[var(--text-tertiary)]">
                              {note.status} · {new Date(note.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                            </div>
                          </div>
                          <div className="flex flex-shrink-0 gap-1">
                            {note.status === 'open' ? (
                              <Button size="icon" variant="ghost" onClick={() => setNoteStatus(note.id, 'resolved')} aria-label="Resolve note">
                                <CheckCircle2 size={15} />
                              </Button>
                            ) : (
                              <Button size="icon" variant="ghost" onClick={() => setNoteStatus(note.id, 'open')} aria-label="Reopen note">
                                <RotateCcw size={15} />
                              </Button>
                            )}
                            <Button size="icon" variant="ghost" onClick={() => removeNote(note.id)} aria-label="Delete note">
                              <Trash2 size={15} />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
            </div>
          </>
        )}
      </aside>
      <ImagePreview image={row ? capturePreview : null} title={captureTitle} onClose={() => setCapturePreview(null)} />
      <Modal open={Boolean(row && copyPreview)} title="Copy store EOD" subtitle="Select and copy the report below." onClose={() => setCopyPreview('')}>
        <Textarea aria-label="Store EOD report" readOnly value={copyPreview} rows={10} className="text-[16px]" />
      </Modal>
    </div>,
    document.body,
  )
}

export function PerformancePage() {
  const storeId = useUiStore((s) => s.storeId)
  const coachingNotes = useDistrictCoachingStore((s) => s.notes)
  const [data, setData] = useState<PerformanceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const storedSort = useMemo(() => readStoredSort(), [])
  const [sortKey, setSortKey] = useState<SortKey>(storedSort?.sortKey ?? 'overallScore')
  const [direction, setDirection] = useState<'asc' | 'desc'>(storedSort?.direction ?? 'desc')
  const [columns, setColumns] = useState<Record<OptionalColumn, boolean>>(() => readStoredColumns())
  const [viewMode, setViewMode] = useState<ViewMode>('ranking')
  const [smartFilter, setSmartFilter] = useState<SmartFilter>('all')
  const [compareStores, setCompareStores] = useState<string[]>([])
  const [previousRanks, setPreviousRanks] = useState(() => readStoredRankSnapshot())
  const [selectedStore, setSelectedStore] = useState<RankedRow | null>(null)
  const [districtCapturing, setDistrictCapturing] = useState(false)
  const [districtImage, setDistrictImage] = useState<ShareImage | null>(null)
  const [districtImageError, setDistrictImageError] = useState('')
  const [districtCopyPreview, setDistrictCopyPreview] = useState('')
  const [districtCopyState, setDistrictCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const districtCaptureRef = useRef<HTMLDivElement | null>(null)
  const rowRefs = useRef<Record<string, HTMLElement | null>>({})
  const cardRefs = useRef<Record<string, HTMLElement | null>>({})
  const {
    copyFormat,
    captureShowTotals,
    captureShowTopFive,
    captureShowOutlook,
    captureMetrics,
  } = useEodSettingsStore()

  const loadData = async (background = false) => {
    if (!background) setLoading(true)
    setError('')
    try {
      setData(await fetchDashboardPerformanceData())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load performance Source')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => loadData(true), SHEET_REFRESH_MS)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    window.localStorage.setItem(SORT_STORAGE_KEY, JSON.stringify({ sortKey, direction }))
  }, [direction, sortKey])

  useEffect(() => {
    window.localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(columns))
  }, [columns])

  const currentStoreId = normalizeStoreId(storeId || MAIN_STORE_ID)
  const isMainDashboard = currentStoreId === MAIN_STORE_ID
  const storeRow = useMemo(() => (
    data?.rows.find((row) => normalizeStoreId(row.storeCode) === currentStoreId) ?? null
  ), [currentStoreId, data?.rows])
  const rankedRows = useMemo(() => rankRows(data?.rows ?? [], previousRanks), [data?.rows, previousRanks])
  const districtAverage = useMemo(() => {
    if (!rankedRows.length) return null
    const sum = rankedRows.reduce((acc, row) => ({
      netRevenuePct: acc.netRevenuePct + row.netRevenuePct,
      accessoryPct: acc.accessoryPct + row.accessoryPct,
      ppPct: acc.ppPct + row.ppPct,
      overallScore: acc.overallScore + row.overallScore,
      traffic: acc.traffic + row.traffic,
    }), { netRevenuePct: 0, accessoryPct: 0, ppPct: 0, overallScore: 0, traffic: 0 })
    return {
      netRevenuePct: sum.netRevenuePct / rankedRows.length,
      accessoryPct: sum.accessoryPct / rankedRows.length,
      ppPct: sum.ppPct / rankedRows.length,
      overallScore: sum.overallScore / rankedRows.length,
      traffic: sum.traffic / rankedRows.length,
    }
  }, [rankedRows])

  useEffect(() => {
    if (!rankedRows.length) return
    const id = window.setTimeout(() => {
      const snapshot = Object.fromEntries(rankedRows.map((row) => [row.store, row.overallRank]))
      window.localStorage.setItem(RANK_SNAPSHOT_KEY, JSON.stringify(snapshot))
      setPreviousRanks(new Map(Object.entries(snapshot).map(([store, rank]) => [store, Number(rank)])))
    }, 1000)
    return () => window.clearTimeout(id)
  }, [data?.updatedAt, rankedRows])

  useEffect(() => {
    if (!selectedStore) return
    const freshRow = rankedRows.find((row) => row.store === selectedStore.store)
    if (freshRow) setSelectedStore(freshRow)
  }, [rankedRows, selectedStore])

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...rankedRows]
      .filter((row) => {
        const dealer = dealerInfoForRow(row)
        const matchesQuery = !q
          || row.store.toLowerCase().includes(q)
          || row.teamName.toLowerCase().includes(q)
          || row.storeCode.toLowerCase().includes(q)
          || dealer.nickname.toLowerCase().includes(q)
          || dealer.location.toLowerCase().includes(q)
        if (!matchesQuery) return false

        if (smartFilter === 'behind') return row.netRevenuePct < 100 || row.accessoryPct < 100 || row.ppPct < 100
        if (smartFilter === 'overGoal') return row.netRevenuePct >= 100 && row.accessoryPct >= 100 && row.ppPct >= 100
        if (smartFilter === 'top5') return row.overallRank <= 5
        if (smartFilter === 'needsAcc') return row.accessoryPct < 80
        if (smartFilter === 'lowPp') return row.ppPct < 80
        if (smartFilter === 'highTraffic') return districtAverage ? row.traffic > districtAverage.traffic : false
        return true
      })
      .sort((a, b) => {
        const result = a[sortKey] - b[sortKey]
        return direction === 'asc' ? result : -result
      })
  }, [direction, districtAverage, query, rankedRows, smartFilter, sortKey])

  const compareRows = useMemo(() => (
    compareStores
      .map((store) => rankedRows.find((row) => row.store === store))
      .filter((row): row is RankedRow => !!row)
  ), [compareStores, rankedRows])

  const openNotesByStore = useMemo(() => (
    coachingNotes.reduce((acc, note) => {
      if (note.status !== 'open') return acc
      const key = normalizeStoreId(note.storeId)
      acc.set(key, (acc.get(key) ?? 0) + 1)
      return acc
    }, new Map<string, number>())
  ), [coachingNotes])

  const todayRows = useMemo(() => {
    const current = storeRow
      ? rankedRows.find((row) => normalizeStoreId(row.storeCode) === currentStoreId)
      : null
    const needsAttention = [...rankedRows]
      .filter((row) => row.goalGapScore > 0)
      .sort((a, b) => b.goalGapScore - a.goalGapScore)
      .slice(0, 4)
    return current ? [current, ...needsAttention.filter((row) => row.store !== current.store).slice(0, 3)] : needsAttention
  }, [currentStoreId, rankedRows, storeRow])

  const insights = useMemo(() => {
    if (!rankedRows.length) return []
    const topOverall = [...rankedRows].sort((a, b) => a.overallRank - b.overallRank)[0]
    const weakestMetric = ([
      ['NR', districtAverage?.netRevenuePct ?? 0],
      ['ACC', districtAverage?.accessoryPct ?? 0],
      ['PP', districtAverage?.ppPct ?? 0],
    ] as [string, number][]).sort((a, b) => a[1] - b[1])[0]
    const closeStores = rankedRows.filter((row) => row.netRevenuePct >= 90 && row.netRevenuePct < 100).length
    const movers = rankedRows.filter((row) => row.movement !== null && row.movement > 0).length
    return [
      topOverall ? `${dealerInfoForRow(topOverall).nickname} leads overall at ${formatPercent(topOverall.overallScore)}.` : '',
      `${weakestMetric[0]} is the district opportunity at ${formatPercent(Number(weakestMetric[1]))}.`,
      closeStores ? `${closeStores} ${closeStores === 1 ? 'store is' : 'stores are'} within 10% of Net Revenue goal.` : 'No stores are within 10% of Net Revenue goal.',
      movers ? `${movers} stores moved up since the last refresh.` : 'No upward rank movement since the last refresh.',
    ].filter(Boolean)
  }, [districtAverage, rankedRows])

  const total = data?.total
  const focusedRow = isMainDashboard ? total : rankedRows.find((row) => row.store === storeRow?.store)
  const focusedRank = storeRow ? rankedRows.find((row) => row.store === storeRow.store) : undefined
  const focusedScore = focusedRow ? (focusedRow.netRevenuePct + focusedRow.accessoryPct + focusedRow.ppPct) / 3 : 0
  const updated = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : ''

  const setSort = (key: SortKey) => {
    if (key === sortKey) {
      setDirection((current) => current === 'desc' ? 'asc' : 'desc')
      return
    }
    setSortKey(key)
    setDirection(key === 'goalGapScore' ? 'asc' : 'desc')
  }

  const toggleColumn = (key: OptionalColumn) => {
    setColumns((current) => ({ ...current, [key]: !current[key] }))
  }

  const toggleCompareStore = (row: RankedRow) => {
    setCompareStores((current) => {
      if (current.includes(row.store)) return current.filter((store) => store !== row.store)
      return [...current, row.store].slice(-4)
    })
  }

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: RankedRow) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setSelectedStore(row)
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const index = filteredRows.findIndex((item) => item.store === row.store)
    const next = filteredRows[index + (event.key === 'ArrowDown' ? 1 : -1)]
    if (next) rowRefs.current[normalizeStoreId(next.storeCode)]?.focus()
  }

  const jumpToMyStore = () => {
    // Only one of the two layouts is visible at a time.
    const target = [rowRefs, cardRefs].map((refs) => refs.current[currentStoreId]).find((element) => element?.offsetParent)
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const copyDistrictEod = async () => {
    if (!total) return
    try {
      await copyDistrictEodToClipboard(total, copyFormat)
      setDistrictCopyState('copied')
    } catch {
      setDistrictCopyState('error')
      setDistrictCopyPreview(districtEodCopyContent(total, copyFormat).plainText)
    } finally {
      window.setTimeout(() => setDistrictCopyState('idle'), 1800)
    }
  }

  const captureDistrict = async () => {
    if (!districtCaptureRef.current || !total || districtCapturing) return
    setDistrictCapturing(true)
    setDistrictImageError('')
    try {
      setDistrictImage(await renderImage(districtCaptureRef.current, 'district-eod.png'))
    } catch {
      setDistrictImageError('Could not create the district image. Try again.')
    } finally {
      setDistrictCapturing(false)
    }
  }

  return (
    <div className="performance-suite district-performance-page flex h-full flex-col overflow-hidden">
      {total && (
        <DistrictEodSheet
          ref={districtCaptureRef}
          total={total}
          rows={rankedRows}
          updated={updated}
          showTotals={captureShowTotals}
          showTopFive={captureShowTopFive}
          showOutlook={captureShowOutlook}
          captureMetrics={captureMetrics}
        />
      )}
      <ModuleHeader
        title="District"
        meta={updated ? `Updated ${updated}, refreshes every minute` : 'Waiting for the first refresh'}
        actions={
          <>
            <div className="w-full lg:w-auto">
            <Input
              type="search"
              aria-label="Search stores"
              icon={<Search size={16} />}
              className="w-full lg:w-56"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search stores"
            />
            </div>
            <Button
              size="sm"
              variant="secondary"
              icon={districtCopyState === 'copied' ? <CheckCircle2 size={15} /> : districtCopyState === 'error' ? <AlertCircle size={15} /> : <Copy size={15} />}
              onClick={copyDistrictEod}
              disabled={!total}
              aria-label="Copy district EOD"
            >
              {districtCopyState === 'copied' ? 'Copied' : districtCopyState === 'error' ? 'Copy failed' : 'Copy EOD'}
            </Button>
            <Button size="sm" variant="secondary" icon={<Camera size={15} />} onClick={captureDistrict} loading={districtCapturing} disabled={!total} aria-label="District image">
              Image
            </Button>
            <Button size="sm" variant="ghost" icon={<RefreshCw size={15} />} onClick={() => loadData()} loading={loading} aria-label="Refresh district">
              Refresh
            </Button>
          </>
        }
      />

      {districtImageError && !districtImage && (
        <InlineNotice tone="danger" title="District image">{districtImageError}</InlineNotice>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 sm:px-5 lg:px-7">
        {error && (
          <InlineNotice className="mb-4" tone="danger" title="District results could not load">
            {error} Check the connection, and that an ad blocker is not blocking Google.
          </InlineNotice>
        )}

        {loading && !data ? <SkeletonDashboard /> : (
          <div className="space-y-5">
            {focusedRow ? (
              <Panel
                title={
                  <>
                    {isMainDashboard ? 'All stores' : dealerInfoForRow(focusedRow).nickname}
                    <Percent value={focusedScore} className="ml-2" />
                  </>
                }
                detail={focusedRank ? `#${focusedRank.overallRank} of ${rankedRows.length} in the district` : `${rankedRows.length} stores`}
                action={focusedRank && viewMode === 'ranking' ? (
                  <Button size="sm" variant="ghost" icon={<LocateFixed size={15} />} onClick={jumpToMyStore}>Find in ranking</Button>
                ) : undefined}
              >
                <CoreGoals
                  row={focusedRow}
                  ranks={focusedRank ? { netRevenue: focusedRank.netRevenueRank, accessory: focusedRank.accessoryRank, pp: focusedRank.ppRank } : undefined}
                />
                <FactList
                  className="mt-5 border-t border-[var(--border)] pt-4"
                  facts={[
                    ['Traffic', formatNumber(focusedRow.traffic)],
                    ['Post conversion', formatPercent(focusedRow.postConv)],
                    ['VL', formatNumber(focusedRow.vl)],
                    ['BTS', formatNumber(focusedRow.bts)],
                    ['HSI', formatNumber(focusedRow.hsi)],
                    ['VISA', formatNumber(focusedRow.visa)],
                    ...(isMainDashboard && data?.summary?.postLeft != null ? [['Postpaid to go', formatNumber(data.summary.postLeft)] as [string, string]] : []),
                  ]}
                />
              </Panel>
            ) : !isMainDashboard && data && (
              <InlineNotice tone="warning" title={`No results row matches store ${currentStoreId}`}>
                Check this login’s store ID and dealer code against the store code in the results sheet, such as 693D or 5383.
              </InlineNotice>
            )}

            <SegmentedControl
              label="District view"
              className="w-fit"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'ranking', label: 'Ranking' },
                { value: 'today', label: 'Where to help' },
                { value: 'compare', label: 'Compare', count: compareRows.length || undefined },
              ]}
            />

            {viewMode === 'today' && (
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <Panel title="Biggest gaps" detail={storeRow ? 'Your store, then the stores furthest from goal' : 'Stores furthest from goal'} flush>
                  {todayRows.map((row) => (
                    <button
                      key={row.store}
                      type="button"
                      onClick={() => setSelectedStore(row)}
                      className="flex w-full items-center justify-between gap-4 border-t border-[var(--border)] px-4 py-3 text-left hover:bg-[var(--reveal-bg)] sm:px-5"
                    >
                      <span className="min-w-0">
                        <span className="flex items-baseline gap-2 text-sm font-medium text-[var(--text)]">
                          <span className="truncate">{dealerInfoForRow(row).nickname}</span>
                          <span className="text-xs font-normal tabular-nums text-[var(--text-tertiary)]">#{row.overallRank}</span>
                          <Movement value={row.movement} />
                        </span>
                        <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">{row.goalGapScore > 0 ? `To go: ${row.goalGapLabel}` : 'Every goal met'}</span>
                      </span>
                      <Percent value={row.overallScore} />
                    </button>
                  ))}
                </Panel>
                <Panel title="What stands out">
                  <ul className="-mt-1 divide-y divide-[var(--border)] text-sm text-[var(--text-secondary)]">
                    {insights.map((insight) => <li key={insight} className="py-2.5">{insight}</li>)}
                  </ul>
                </Panel>
              </div>
            )}

            {viewMode === 'compare' && (
              <Panel
                title="Compare stores"
                detail="Up to four. Tick stores in the ranking below."
                action={compareRows.length > 0 && <Button size="sm" variant="ghost" onClick={() => setCompareStores([])}>Clear</Button>}
                flush
              >
                {compareRows.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[32rem] text-left text-sm">
                      <thead>
                        <tr className="border-t border-[var(--border)]">
                          <td className="px-4 py-3 sm:px-5" />
                          {compareRows.map((row) => (
                            <th key={row.store} scope="col" className="px-4 py-3 text-right font-semibold text-[var(--text)]">
                              {dealerInfoForRow(row).nickname}
                              <span className="block text-xs font-normal text-[var(--text-tertiary)]">#{row.overallRank}</span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {COMPARE_ROWS.map(({ label, render }) => (
                          <tr key={label} className="border-t border-[var(--border)]">
                            <th scope="row" className="px-4 py-3 font-normal text-[var(--text-secondary)] sm:px-5">{label}</th>
                            {compareRows.map((row) => <td key={row.store} className="px-4 py-3 text-right font-medium text-[var(--text)]">{render(row)}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            )}

            {viewMode !== 'today' && (
              <Panel flush>
                <div className="flex flex-col gap-3 px-4 py-3 sm:px-5 xl:flex-row xl:items-center xl:justify-between">
                  <div className="control-strip -mx-4 px-4 sm:mx-0 sm:px-0" role="group" aria-label="Filter stores">
                    {FILTERS.map((filter) => (
                      <ToggleChip key={filter.key} active={smartFilter === filter.key} onClick={() => setSmartFilter(filter.key)}>{filter.label}</ToggleChip>
                    ))}
                  </div>
                  <div className="flex shrink-0 items-center gap-2 lg:hidden">
                    <Select aria-label="Sort by" value={sortKey} onChange={(event) => setSort(event.target.value as SortKey)}>
                      {SORT_OPTIONS.map((option) => <option key={option.key} value={option.key}>Sort by {option.label}</option>)}
                    </Select>
                    <Button size="icon" variant="secondary" onClick={() => setDirection((current) => current === 'desc' ? 'asc' : 'desc')} aria-label={direction === 'desc' ? 'Highest first' : 'Lowest first'}>
                      {direction === 'desc' ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
                    </Button>
                  </div>
                  <div className="hidden shrink-0 items-center gap-1.5 lg:flex" role="group" aria-label="Columns shown">
                    <span className="mr-1 text-xs text-[var(--text-secondary)]">Show</span>
                    {COLUMN_OPTIONS.map((column) => (
                      <ToggleChip key={column.key} active={columns[column.key]} onClick={() => toggleColumn(column.key)}>{column.label}</ToggleChip>
                    ))}
                  </div>
                </div>

                {filteredRows.length === 0 && (
                  <p className="border-t border-[var(--border)] px-6 py-14 text-center text-sm text-[var(--text-secondary)]">
                    {rankedRows.length ? 'No stores match this search and filter.' : 'No store results yet.'}
                  </p>
                )}

                {filteredRows.length > 0 && (
                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs text-[var(--text-secondary)]">
                        <tr className="border-t border-[var(--border)]">
                          <th className="w-12 py-2.5 pl-5 font-medium"><span className="sr-only">Compare</span></th>
                          <SortHeader sort="overallScore" label="Store" {...{ sortKey, direction, setSort }} />
                          <SortHeader sort="netRevenuePct" label="Net revenue" {...{ sortKey, direction, setSort }} />
                          <SortHeader sort="accessoryPct" label="Accessories" {...{ sortKey, direction, setSort }} />
                          <SortHeader sort="ppPct" label="Total PP" {...{ sortKey, direction, setSort }} />
                          {columns.traffic && <SortHeader sort="traffic" label="Traffic" align="right" {...{ sortKey, direction, setSort }} />}
                          {columns.postConv && <th className="px-3 py-2.5 text-right font-medium">Conv.</th>}
                          {columns.products && ['VL', 'BTS', 'HSI', 'VISA'].map((label) => <th key={label} className="px-3 py-2.5 text-right font-medium">{label}</th>)}
                          <th className="w-10" />
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRows.map((row) => {
                          const dealer = dealerInfoForRow(row)
                          const isCurrentStore = normalizeStoreId(row.storeCode) === currentStoreId
                          const openNoteCount = openNotesByStore.get(normalizeStoreId(row.storeCode)) ?? 0
                          return (
                            <tr
                              key={row.store}
                              ref={(element) => { rowRefs.current[normalizeStoreId(row.storeCode)] = element }}
                              className={`cursor-pointer border-t border-[var(--border)] align-top ${isCurrentStore ? 'bg-[var(--accent-light)]' : 'hover:bg-[var(--reveal-bg)]'}`}
                              onClick={() => setSelectedStore(row)}
                              tabIndex={0}
                              onKeyDown={(event) => handleRowKeyDown(event, row)}
                            >
                              <td className="py-3.5 pl-5">
                                <CompareBox checked={compareStores.includes(row.store)} name={dealer.nickname} onToggle={() => toggleCompareStore(row)} />
                              </td>
                              <td className="px-3 py-3">
                                <div className="flex items-baseline gap-3">
                                  <span className="w-8 shrink-0 text-right font-display text-lg font-bold text-[var(--text)]">{row.overallRank}</span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 font-semibold text-[var(--text)]">{dealer.nickname} <Movement value={row.movement} /></div>
                                    <div className="text-xs text-[var(--text-secondary)]">{dealer.location}, {dealer.code}</div>
                                    <div className="mt-1 flex gap-2 text-xs">
                                      <Percent value={row.overallScore} />
                                      {openNoteCount > 0 && <span className="text-[var(--text-secondary)]">{openNoteCount} open note{openNoteCount === 1 ? '' : 's'}</span>}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3"><ScoreCell value={formatDollars(row.netRevenue)} goal={columns.goals ? formatDollars(row.netRevenueGoal) : undefined} percent={row.netRevenuePct} rank={row.netRevenueRank} /></td>
                              <td className="px-3 py-3"><ScoreCell value={formatDollars(row.accessoryRevenue)} goal={columns.goals ? formatDollars(row.accessoryGoal) : undefined} percent={row.accessoryPct} rank={row.accessoryRank} /></td>
                              <td className="px-3 py-3"><ScoreCell value={formatNumber(row.totalPp)} goal={columns.goals ? formatNumber(row.dortGoal) : undefined} percent={row.ppPct} rank={row.ppRank} /></td>
                              {columns.traffic && <td className="px-3 py-3 text-right">{formatNumber(row.traffic)}</td>}
                              {columns.postConv && <td className="px-3 py-3 text-right">{formatPercent(row.postConv)}</td>}
                              {columns.products && [row.vl, row.bts, row.hsi, row.visa].map((value, index) => <td key={index} className="px-3 py-3 text-right">{formatNumber(value)}</td>)}
                              <td className="py-3.5 pr-4 text-right text-[var(--text-tertiary)]"><ChevronRight size={16} className="inline" /></td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <ul className="lg:hidden">
                  {filteredRows.map((row) => {
                    const dealer = dealerInfoForRow(row)
                    const isCurrentStore = normalizeStoreId(row.storeCode) === currentStoreId
                    return (
                      <li
                        key={row.store}
                        ref={(element) => { cardRefs.current[normalizeStoreId(row.storeCode)] = element }}
                        className={`flex border-t border-[var(--border)] ${isCurrentStore ? 'bg-[var(--accent-light)]' : ''}`}
                      >
                        <button type="button" onClick={() => setSelectedStore(row)} className="flex min-w-0 flex-1 gap-3 py-3.5 pl-4 text-left sm:pl-5">
                          <span className="w-7 shrink-0 font-display text-xl font-bold leading-6 tabular-nums text-[var(--text)]">{row.overallRank}</span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-3">
                              <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[var(--text)]"><span className="truncate">{dealer.nickname}</span> <Movement value={row.movement} /></span>
                              <Percent value={row.overallScore} />
                            </span>
                            <span className="block truncate text-xs text-[var(--text-secondary)]">{dealer.location}, {dealer.code}</span>
                            <span className="mt-2.5 grid grid-cols-3 gap-4 text-xs">
                              {([['NR', row.netRevenuePct], ['ACC', row.accessoryPct], ['PP', row.ppPct]] as const).map(([label, value]) => (
                                <span key={label}>
                                  <span className="flex justify-between gap-1 text-[var(--text-secondary)]">{label} <Percent value={Math.round(value)} /></span>
                                  <GoalBar percent={value} className="mt-1 h-1.5" />
                                </span>
                              ))}
                            </span>
                          </span>
                        </button>
                        <div className="flex shrink-0 items-start px-3 pt-2.5">
                          <CompareBox checked={compareStores.includes(row.store)} name={dealer.nickname} onToggle={() => toggleCompareStore(row)} />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </Panel>
            )}
          </div>
        )}
      </div>
      {createPortal(
        <>
          <Modal
            open={Boolean(districtCopyPreview)}
            title="Copy district EOD"
            subtitle="Select and copy the report below."
            onClose={() => setDistrictCopyPreview('')}
          >
            <Textarea aria-label="District EOD report" readOnly value={districtCopyPreview} rows={10} className="text-[16px]" />
          </Modal>
          <ImagePreview image={districtImage} title="District EOD" onClose={() => setDistrictImage(null)} />
        </>,
        document.body,
      )}
      {selectedStore && <StoreDetailDrawer row={selectedStore} storeCount={rankedRows.length} updated={updated} districtAverage={districtAverage} onClose={() => setSelectedStore(null)} />}
    </div>
  )
}
