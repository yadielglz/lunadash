import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Target,
  Trash2,
  Users,
} from 'lucide-react'
import { Button } from '../../ui/Button'
import { Input, Select, Textarea } from '../../ui/Input'
import { Modal } from '../../ui/Modal'
import { EmptyState, InlineNotice, ModuleHeader, SegmentedControl } from '../../ui/ModulePrimitives'
import { useCommissionSnapshotStore, type CommissionSnapshot } from '../../../store/commissionSnapshotStore'
import { useUiStore } from '../../../store/uiStore'
import { useActiveEmployees, type Employee } from '../../../store/scheduleStore'
import { normalizeStoreId } from '../../../lib/storeIds'
import { cn } from '../../../lib/utils'
import { dbGetCommissionSnapshots } from '../../../lib/supabase'
import { getDealerInfo } from '../../../lib/dealers'
import { latestCommissionBoard } from '../../../lib/commissionImage'
import { renderImage, type ShareImage } from '../../../lib/shareImage'
import { ImagePreview } from '../../shared/ImagePreview'
import { CommissionSheet, LETTER_PIXEL_RATIO } from './CommissionSheet'

const todayKey = () => {
  const now = new Date()
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

type NumberField =
  | 'commission'
  | 'commissionOpportunity'
  | 'accessories'
  | 'accessoryGoal'
  | 'revenue'
  | 'revenueGoal'
  | 'vaf'
  | 'vafGoal'
  | 'voiceLines'
  | 'voiceLinesGoal'
  | 'bts'
  | 'btsGoal'
type MetricKey = 'accessories' | 'revenue' | 'vaf' | 'voiceLines' | 'bts'
type SummaryMode = 'daily' | 'mtd' | 'need'
type EntryView = 'cards' | 'table'
type StoreGoalField = 'accessoryGoal' | 'revenueGoal' | 'vafGoal' | 'voiceLinesGoal' | 'btsGoal'
type StoreGoalDefaults = Record<StoreGoalField, number>
type SaveFieldId = string

const BOARD_METRICS: Array<{
  key: MetricKey
  goalKey: StoreGoalField
  label: string
  shortLabel: string
  money?: boolean
}> = [
  { key: 'accessories', goalKey: 'accessoryGoal', label: 'Accessory', shortLabel: 'Acc', money: true },
  { key: 'revenue', goalKey: 'revenueGoal', label: 'Revenue', shortLabel: 'Rev', money: true },
  { key: 'vaf', goalKey: 'vafGoal', label: 'VAF', shortLabel: 'VAF', money: true },
  { key: 'voiceLines', goalKey: 'voiceLinesGoal', label: 'Voice lines', shortLabel: 'Voice' },
  { key: 'bts', goalKey: 'btsGoal', label: 'BTS', shortLabel: 'BTS' },
]

const STORE_GOAL_FIELDS = BOARD_METRICS.map((metric) => metric.goalKey)
const emptyStoreGoalDefaults: StoreGoalDefaults = {
  accessoryGoal: 0,
  revenueGoal: 0,
  vafGoal: 0,
  voiceLinesGoal: 0,
  btsGoal: 0,
}

function formatMoney(value: number) {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatDecimal(value: number) {
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function formatMetricValue(value: number, money?: boolean) {
  return money ? formatMoney(value) : formatDecimal(value)
}

function goalPercent(actual: number, goal: number) {
  if (!goal) return null
  return (actual / goal) * 100
}

function capturePercent(actual: number, opportunity: number) {
  if (!opportunity) return null
  return (actual / opportunity) * 100
}

function formatGoalPercent(value: number | null) {
  if (value === null) return '-'
  return `${value.toFixed(0)}%`
}

function progressTone(value: number | null) {
  if (value === null) return {
    text: 'text-[var(--text-tertiary)]',
    bar: 'bg-[var(--surface-3)]',
  }
  if (value >= 100) return {
    text: 'text-[var(--status-good-text)]',
    bar: 'bg-[var(--status-good)]',
  }
  if (value >= 80) return {
    text: 'text-[var(--status-warn-text)]',
    bar: 'bg-[var(--status-warn)]',
  }
  return {
    text: 'text-[var(--status-danger-text)]',
    bar: 'bg-[var(--status-danger)]',
  }
}

function daysInSelectedMonth(dateKey: string) {
  const [year, month] = dateKey.split('-').map(Number)
  return new Date(year, month, 0).getDate()
}

function selectedDayOfMonth(dateKey: string) {
  return Number(dateKey.slice(8, 10)) || 1
}

function remainingSellingDaysInMonth(dateKey: string) {
  const [year, month] = dateKey.split('-').map(Number)
  const daysInMonth = daysInSelectedMonth(dateKey)
  const selectedDay = selectedDayOfMonth(dateKey)
  let sellingDays = 0

  for (let day = selectedDay + 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, month - 1, day, 12)
    if (date.getDay() !== 0) sellingDays += 1
  }

  return Math.max(1, sellingDays)
}

function monthKey(dateKey: string) {
  return dateKey.slice(0, 7)
}

function eomDailyNeed(mtdActual: number, monthGoal: number, dateKey: string) {
  const daysLeft = remainingSellingDaysInMonth(dateKey)
  return Math.max(0, monthGoal - mtdActual) / daysLeft
}

function parseMetric(value: string) {
  const parsed = Number(value.replace(/[$,\s]/g, ''))
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0
}

function storeGoalDefaultsKey(storeId: string) {
  return `luna-commission-goal-defaults:${normalizeStoreId(storeId)}`
}

function normalizeStoreGoalDefaults(value: unknown): StoreGoalDefaults {
  if (!value || typeof value !== 'object') return { ...emptyStoreGoalDefaults }
  const record = value as Partial<Record<StoreGoalField, unknown>>
  return STORE_GOAL_FIELDS.reduce((defaults, field) => {
    const numberValue = Number(record[field])
    defaults[field] = Number.isFinite(numberValue) ? Math.max(0, numberValue) : 0
    return defaults
  }, { ...emptyStoreGoalDefaults })
}

function readStoreGoalDefaults(storeId: string): StoreGoalDefaults {
  try {
    const raw = window.localStorage.getItem(storeGoalDefaultsKey(storeId))
    return normalizeStoreGoalDefaults(raw ? JSON.parse(raw) : null)
  } catch {
    return { ...emptyStoreGoalDefaults }
  }
}

function saveStoreGoalDefaults(storeId: string, defaults: StoreGoalDefaults) {
  window.localStorage.setItem(storeGoalDefaultsKey(storeId), JSON.stringify(defaults))
}

function sortCommissionSnapshots(snapshots: CommissionSnapshot[]) {
  return [...snapshots].sort((a, b) => {
    if (a.snapshotDate !== b.snapshotDate) return b.snapshotDate.localeCompare(a.snapshotDate)
    return a.sortOrder - b.sortOrder || a.employeeName.localeCompare(b.employeeName)
  })
}

function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00`)
  date.setDate(date.getDate() + days)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function formatDateLabel(dateKey: string, options?: Intl.DateTimeFormatOptions) {
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString([], options ?? { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatTimeLabel(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function initialsForName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '--'
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')
}

function numericInputValue(snapshot: CommissionSnapshot, field: NumberField) {
  const value = snapshot[field]
  return value === 0 ? '' : String(value)
}

function saveFieldId(snapshotId: string, field: NumberField | 'notes' | 'employeeName') {
  return `${snapshotId}:${field}`
}

function focusRelativeEditor(element: HTMLElement, offset: 1 | -1) {
  const editors = Array.from(document.querySelectorAll<HTMLElement>('[data-commission-editor="true"]'))
    .filter((editor) => {
      if (editor.hasAttribute('disabled') || editor.getAttribute('aria-disabled') === 'true') return false
      const rect = editor.getBoundingClientRect()
      const style = window.getComputedStyle(editor)
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden'
    })
  const index = editors.indexOf(element)
  if (index === -1) return
  const next = editors[index + offset]
  if (!next) return

  requestAnimationFrame(() => {
    next.focus({ preventScroll: true })
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (next instanceof HTMLInputElement || next instanceof HTMLTextAreaElement) next.select()
  })
}

function handleNumberEditorKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter') return
  event.preventDefault()
  const target = event.currentTarget
  const offset = event.shiftKey ? -1 : 1
  target.blur()
  focusRelativeEditor(target, offset)
}

function handleNotesEditorKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    event.currentTarget.blur()
  }
}

function SavedCheck({ show }: { show: boolean }) {
  if (!show) return null
  return <Check size={13} className="text-[var(--status-good-text)]" />
}

function ProgressBar({ value }: { value: number | null }) {
  const tone = progressTone(value)
  const width = value === null ? 0 : Math.min(100, Math.max(0, value))

  return (
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]">
      <div className={cn('h-full rounded-full transition-all duration-300', tone.bar)} style={{ width: `${width}%` }} />
    </div>
  )
}

function MetricCardFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col justify-between px-4 py-3">
      {children}
    </div>
  )
}

function MetricSummary({
  label,
  value,
  detail,
  status,
}: {
  label: string
  value: string
  detail: string
  status: number | null
}) {
  const tone = progressTone(status)

  return (
    <div className="min-w-0 px-4 py-3">
      <div className="text-sm text-[var(--text-secondary)]">{label}</div>
      <div className="mt-0.5 font-display text-xl font-bold tabular-nums text-[var(--text)]">{value}</div>
      <ProgressBar value={status} />
      <div className="mt-1.5 text-xs text-[var(--text-secondary)]">
        <span className={`mr-1.5 font-semibold tabular-nums ${tone.text}`}>{formatGoalPercent(status)}</span>
        {detail}
      </div>
    </div>
  )
}

function NumberEditor({
  snapshot,
  field,
  ariaLabel,
  placeholder,
  savedField,
  onUpdateNumber,
  className,
}: {
  snapshot: CommissionSnapshot
  field: NumberField
  ariaLabel: string
  placeholder: string
  savedField: SaveFieldId
  onUpdateNumber: (snapshot: CommissionSnapshot, field: NumberField, value: string, savedId: SaveFieldId) => void
  className?: string
}) {
  const fieldId = saveFieldId(snapshot.id, field)
  const saved = savedField === fieldId

  return (
    <Input
      aria-label={ariaLabel}
      data-commission-editor="true"
      inputMode="decimal"
      defaultValue={numericInputValue(snapshot, field)}
      onBlur={(event) => onUpdateNumber(snapshot, field, event.target.value, fieldId)}
      onKeyDown={handleNumberEditorKeyDown}
      className={cn(
        'h-9 text-center tabular-nums',
        saved && 'border-[var(--status-good-border)] focus:border-[var(--status-good-border)]',
        className
      )}
      suffix={<SavedCheck show={saved} />}
      placeholder={placeholder}
    />
  )
}

function MetricCell({
  snapshot,
  metric,
  canEdit,
  onUpdateNumber,
  savedField,
}: {
  snapshot: CommissionSnapshot
  metric: typeof BOARD_METRICS[number]
  canEdit: boolean
  onUpdateNumber: (snapshot: CommissionSnapshot, field: NumberField, value: string, savedId: SaveFieldId) => void
  savedField: SaveFieldId
}) {
  const actual = snapshot[metric.key]
  const goal = snapshot[metric.goalKey]
  const percentToGoal = goalPercent(actual, goal)

  return (
    <MetricCardFrame>
      <div>
        <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
          <div className="min-w-0">
            <div className="text-sm text-[var(--text-secondary)]">{metric.label}</div>
            <div className="mt-0.5 truncate font-display text-lg font-bold tabular-nums text-[var(--text)]">
              {formatMetricValue(actual, metric.money)}
            </div>
          </div>
          <span className={cn("text-sm font-semibold tabular-nums", progressTone(percentToGoal).text)}>{formatGoalPercent(percentToGoal)}</span>
        </div>
        <ProgressBar value={percentToGoal} />
      </div>

      <div className="mt-2">
        {canEdit ? (
          <div>
            <div className="mb-1.5 grid grid-cols-2 gap-2 text-2xs font-semibold first-letter:uppercase text-[var(--text-tertiary)]">
              <span>Actual</span>
              <span>Goal</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <NumberEditor
                snapshot={snapshot}
                field={metric.key}
                ariaLabel={`${metric.label} actual`}
                placeholder="0"
                savedField={savedField}
                onUpdateNumber={onUpdateNumber}
              />
              <NumberEditor
                snapshot={snapshot}
                field={metric.goalKey}
                ariaLabel={`${metric.label} goal`}
                placeholder="0"
                savedField={savedField}
                onUpdateNumber={onUpdateNumber}
              />
            </div>
          </div>
        ) : (
          <div className="text-xs tabular-nums text-[var(--text-secondary)]">
            Goal <span>
              {goal ? formatMetricValue(goal, metric.money) : 'not set'}
            </span>
          </div>
        )}
      </div>
    </MetricCardFrame>
  )
}

function CommissionCell({
  snapshot,
  canEdit,
  onUpdateNumber,
  savedField,
}: {
  snapshot: CommissionSnapshot
  canEdit: boolean
  onUpdateNumber: (snapshot: CommissionSnapshot, field: NumberField, value: string, savedId: SaveFieldId) => void
  savedField: SaveFieldId
}) {
  const capture = capturePercent(snapshot.commission, snapshot.commissionOpportunity)
  const missed = Math.max(0, snapshot.commissionOpportunity - snapshot.commission)

  return (
    <MetricCardFrame>
      <div>
        <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
          <div className="min-w-0">
            <div className="text-sm text-[var(--text-secondary)]">Commission</div>
            <div className="mt-0.5 truncate font-display text-lg font-bold tabular-nums text-[var(--text)]">{formatMoney(snapshot.commission)}</div>
          </div>
          <span className={cn("text-sm font-semibold tabular-nums", progressTone(capture).text)}>{formatGoalPercent(capture)}</span>
        </div>
        <ProgressBar value={capture} />
      </div>

      <div className="mt-2">
        {canEdit ? (
          <div>
            <div className="mb-1.5 grid grid-cols-2 gap-2 text-2xs font-semibold first-letter:uppercase text-[var(--text-tertiary)]">
              <span>Paid</span>
              <span>Opp</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <NumberEditor
                snapshot={snapshot}
                field="commission"
                ariaLabel="Commission actual"
                placeholder="$0"
                savedField={savedField}
                onUpdateNumber={onUpdateNumber}
              />
              <NumberEditor
                snapshot={snapshot}
                field="commissionOpportunity"
                ariaLabel="Commission opportunity"
                placeholder="$0"
                savedField={savedField}
                onUpdateNumber={onUpdateNumber}
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-md bg-[var(--surface-2)] px-2 py-1.5">
              <span className="text-2xs font-semibold first-letter:uppercase text-[var(--text-tertiary)]">Open</span>
              <span className="truncate text-xs font-semibold tabular-nums text-[var(--text-secondary)]">{missed ? formatMoney(missed) : '-'}</span>
            </div>
          </div>
        ) : (
          <div className="text-xs tabular-nums text-[var(--text-secondary)]">
            {snapshot.commissionOpportunity ? `Opportunity ${formatMoney(snapshot.commissionOpportunity)}` : 'No opportunity set'}
            {missed > 0 && <span className="block">{formatMoney(missed)} open</span>}
          </div>
        )}
      </div>
    </MetricCardFrame>
  )
}

function BulkEntryTable({
  snapshots,
  canEdit,
  commissionableEmployees,
  savedField,
  onUpdateRow,
  onUpdateNumber,
  onRemove,
}: {
  snapshots: CommissionSnapshot[]
  canEdit: boolean
  commissionableEmployees: Employee[]
  savedField: SaveFieldId
  onUpdateRow: (snapshot: CommissionSnapshot, updates: Partial<CommissionSnapshot>, savedId?: SaveFieldId) => void
  onUpdateNumber: (snapshot: CommissionSnapshot, field: NumberField, value: string, savedId: SaveFieldId) => void
  onRemove: (snapshot: CommissionSnapshot) => void
}) {
  const tableFields: Array<{ field: NumberField; label: string; placeholder: string }> = [
    { field: 'commission', label: 'Paid', placeholder: '$0' },
    { field: 'commissionOpportunity', label: 'Opp', placeholder: '$0' },
    ...BOARD_METRICS.flatMap((metric) => [
      { field: metric.key, label: metric.shortLabel, placeholder: metric.money ? '$0' : '0' },
      { field: metric.goalKey, label: `${metric.shortLabel} Goal`, placeholder: metric.money ? '$0' : '0' },
    ]),
  ]

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-2)]">
      <div className="overflow-x-auto">
        <table className="min-w-[1320px] border-separate border-spacing-0 text-left text-xs">
          <thead className="bg-[var(--surface-solid)] text-2xs font-semibold first-letter:uppercase text-[var(--text-tertiary)]">
            <tr>
              <th className="sticky left-0 z-20 w-56 border-b border-r border-[var(--border)] bg-[var(--surface-solid)] px-3 py-2">Rep</th>
              {tableFields.map((item) => (
                <th key={item.field} className="w-24 border-b border-[var(--border)] px-2 py-2 text-center">
                  {item.label}
                </th>
              ))}
              <th className="w-72 border-b border-[var(--border)] px-2 py-2">Notes</th>
              {canEdit && <th className="w-12 border-b border-[var(--border)] px-2 py-2" />}
            </tr>
          </thead>
          <tbody>
            {snapshots.map((snapshot) => {
              const nameSaved = savedField === saveFieldId(snapshot.id, 'employeeName')
              const notesSaved = savedField === saveFieldId(snapshot.id, 'notes')

              return (
                <tr key={snapshot.id} className="odd:bg-surface/35">
                  <td className="sticky left-0 z-10 border-r border-t border-[var(--border)] bg-[var(--surface-solid)] px-2 py-2 align-top">
                    {canEdit ? (
                      <div className="relative">
                        <Select
                          aria-label="Rep name"
                          data-commission-editor="true"
                          value={snapshot.employeeName}
                          onChange={(event) => onUpdateRow(snapshot, { employeeName: event.target.value }, saveFieldId(snapshot.id, 'employeeName'))}
                          className={cn('h-8 pr-8 text-xs', nameSaved && 'border-[var(--status-good-border)] focus:border-[var(--status-good-border)]')}
                        >
                          {snapshot.employeeName && !commissionableEmployees.some((employee) => employee.name === snapshot.employeeName) && (
                            <option value={snapshot.employeeName}>{snapshot.employeeName}</option>
                          )}
                          {commissionableEmployees.map((employee) => (
                            <option key={employee.id} value={employee.name}>
                              {employee.name}
                            </option>
                          ))}
                        </Select>
                        <span className="pointer-events-none absolute right-8 top-1/2 -translate-y-1/2">
                          <SavedCheck show={nameSaved} />
                        </span>
                      </div>
                    ) : (
                      <div className="truncate py-1 text-sm font-semibold text-[var(--text)]">{snapshot.employeeName || '-'}</div>
                    )}
                    <div className="mt-1 text-2xs text-[var(--text-tertiary)]">
                      Capture {formatGoalPercent(capturePercent(snapshot.commission, snapshot.commissionOpportunity))}
                    </div>
                  </td>
                  {tableFields.map((item) => (
                    <td key={item.field} className="border-t border-[var(--border)] px-1.5 py-2 align-top">
                      {canEdit ? (
                        <NumberEditor
                          snapshot={snapshot}
                          field={item.field}
                          ariaLabel={`${snapshot.employeeName || 'Rep'} ${item.label}`}
                          placeholder={item.placeholder}
                          savedField={savedField}
                          onUpdateNumber={onUpdateNumber}
                          className="h-8 min-w-[5.5rem] px-2 text-xs"
                        />
                      ) : (
                        <div className="py-1 text-center text-sm font-semibold tabular-nums text-[var(--text-secondary)]">
                          {snapshot[item.field] ? formatDecimal(snapshot[item.field]) : '-'}
                        </div>
                      )}
                    </td>
                  ))}
                  <td className="border-t border-[var(--border)] px-1.5 py-2 align-top">
                    {canEdit ? (
                      <div className="relative">
                        <Textarea
                          aria-label={`${snapshot.employeeName || 'Rep'} notes`}
                          data-commission-editor="true"
                          defaultValue={snapshot.notes}
                          rows={1}
                          onBlur={(event) => onUpdateRow(snapshot, { notes: event.target.value }, saveFieldId(snapshot.id, 'notes'))}
                          onKeyDown={handleNotesEditorKeyDown}
                          className={cn(
                            'min-h-8 min-w-[16rem] resize-y px-2 py-1.5 text-xs',
                            notesSaved && 'border-[var(--status-good-border)] focus:border-[var(--status-good-border)]'
                          )}
                          placeholder="Notes"
                        />
                        <span className="pointer-events-none absolute right-2 top-2">
                          <SavedCheck show={notesSaved} />
                        </span>
                      </div>
                    ) : (
                      <div className="min-h-8 whitespace-pre-wrap py-1 text-xs text-[var(--text-secondary)]">
                        {snapshot.notes || '-'}
                      </div>
                    )}
                  </td>
                  {canEdit && (
                    <td className="border-t border-[var(--border)] px-1.5 py-2 align-top">
                      <Button size="icon" variant="danger" onClick={() => onRemove(snapshot)} aria-label={`Remove ${snapshot.employeeName || 'row'}`} className="h-8 w-8">
                        <Trash2 size={13} />
                      </Button>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function RepCoachStrip({ snapshot }: { snapshot: CommissionSnapshot }) {
  const goals = BOARD_METRICS.map((metric) => ({
    label: metric.shortLabel,
    percent: goalPercent(snapshot[metric.key], snapshot[metric.goalKey]),
  })).filter((item) => item.percent !== null)
  const hitCount = goals.filter((item) => (item.percent ?? 0) >= 100).length
  const topGap = goals
    .filter((item) => (item.percent ?? 0) < 100)
    .sort((a, b) => (a.percent ?? 0) - (b.percent ?? 0))[0]

  return (
    <p className="text-xs tabular-nums text-[var(--text-secondary)]">
      {hitCount} of {goals.length || BOARD_METRICS.length} goals met.{' '}
      {topGap ? <span className="font-medium text-[var(--status-warn-text)]">Coach {topGap.label}.</span> : goals.length > 0 ? 'On pace.' : ''}
    </p>
  )
}

function RepHeader({
  snapshot,
  canEdit,
  commissionableEmployees,
  onUpdate,
  onRemove,
  savedField,
}: {
  snapshot: CommissionSnapshot
  canEdit: boolean
  commissionableEmployees: Employee[]
  onUpdate: (updates: Partial<CommissionSnapshot>, savedId?: SaveFieldId) => void
  onRemove: () => void
  savedField: SaveFieldId
}) {
  const nameSaved = savedField === saveFieldId(snapshot.id, 'employeeName')

  return (
    <div className="flex items-center gap-3 px-4 pt-3.5">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-light)] text-sm font-bold text-[var(--accent)]">
        {initialsForName(snapshot.employeeName)}
      </div>
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        {canEdit ? (
              <div className="relative mb-1 sm:mb-0 sm:w-64">
                <Select
                  aria-label="Rep name"
                  data-commission-editor="true"
                  value={snapshot.employeeName}
                  onChange={(event) => onUpdate({ employeeName: event.target.value }, saveFieldId(snapshot.id, 'employeeName'))}
                  className={cn('h-9 pr-8', nameSaved && 'border-[var(--status-good-border)] focus:border-[var(--status-good-border)]')}
                >
                  {snapshot.employeeName && !commissionableEmployees.some((employee) => employee.name === snapshot.employeeName) && (
                    <option value={snapshot.employeeName}>{snapshot.employeeName}</option>
                  )}
                  {commissionableEmployees.map((employee) => (
                    <option key={employee.id} value={employee.name}>
                      {employee.name}
                    </option>
                  ))}
                </Select>
                <span className="pointer-events-none absolute right-8 top-1/2 -translate-y-1/2">
                  <SavedCheck show={nameSaved} />
                </span>
              </div>
        ) : (
          <div className="truncate text-base font-bold text-[var(--text)]">{snapshot.employeeName || '-'}</div>
        )}
        <RepCoachStrip snapshot={snapshot} />
      </div>
      {canEdit && (
        <Button size="icon" variant="ghost" onClick={onRemove} aria-label={`Remove ${snapshot.employeeName || 'row'}`}>
          <Trash2 size={16} />
        </Button>
      )}
    </div>
  )
}

function isCommissionableEmployee(employee: Employee, storeId: string) {
  const employeeStoreId = normalizeStoreId(employee.storeId ?? storeId)
  const role = employee.role.trim().toLowerCase().replace(/\s+/g, ' ')
  const isManagerRole = role === 'store manager'
    || role.includes('store manager')
    || role === 'retail store manager'
    || role === 'rsm'
  return employeeStoreId === storeId && !isManagerRole
}

export function CommissionSnapshotPage() {
  const { snapshots, addSnapshot, updateSnapshot, removeSnapshot } = useCommissionSnapshotStore()
  const employees = useActiveEmployees()
  const { accessLabel, accessRole, storeId } = useUiStore()
  const [selectedDate, setSelectedDate] = useState(todayKey())
  const [summaryMode, setSummaryMode] = useState<SummaryMode>('daily')
  const [entryView, setEntryView] = useState<EntryView>('cards')
  const [lastSavedAt, setLastSavedAt] = useState('')
  const [savedField, setSavedField] = useState<SaveFieldId>('')
  const [storeGoalDefaults, setStoreGoalDefaults] = useState(() => readStoreGoalDefaults(storeId))
  const [goalDraft, setGoalDraft] = useState<StoreGoalDefaults>(() => readStoreGoalDefaults(storeId))
  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [captureImage, setCaptureImage] = useState<ShareImage | null>(null)
  const [captureError, setCaptureError] = useState('')
  const latestSeenUpdateRef = useRef('')
  const savedFieldTimerRef = useRef<number | null>(null)
  const canEdit = accessRole === 'admin' || accessRole === 'district_manager'
  const normalizedStoreId = normalizeStoreId(storeId)

  useEffect(() => () => {
    if (savedFieldTimerRef.current) window.clearTimeout(savedFieldTimerRef.current)
  }, [])

  useEffect(() => {
    const defaults = readStoreGoalDefaults(normalizedStoreId)
    setStoreGoalDefaults(defaults)
    setGoalDraft(defaults)
  }, [normalizedStoreId])

  const commissionableEmployees = useMemo(() => (
    employees
      .filter((employee) => isCommissionableEmployee(employee, normalizedStoreId))
      .sort((a, b) => {
        const aOrder = a.sortOrder ?? Number.MAX_SAFE_INTEGER
        const bOrder = b.sortOrder ?? Number.MAX_SAFE_INTEGER
        if (aOrder !== bOrder) return aOrder - bOrder
        return a.name.localeCompare(b.name)
      })
  ), [employees, normalizedStoreId])

  const storeSnapshots = useMemo(() => (
    snapshots
      .filter((snapshot) => normalizeStoreId(snapshot.storeId ?? '') === normalizedStoreId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.employeeName.localeCompare(b.employeeName))
  ), [normalizedStoreId, snapshots])

  const latestSnapshot = useMemo(() => (
    storeSnapshots.reduce<CommissionSnapshot | null>((latest, snapshot) => {
      if (!latest) return snapshot
      if (snapshot.updatedAt !== latest.updatedAt) return snapshot.updatedAt > latest.updatedAt ? snapshot : latest
      if (snapshot.snapshotDate !== latest.snapshotDate) return snapshot.snapshotDate > latest.snapshotDate ? snapshot : latest
      return snapshot
    }, null)
  ), [storeSnapshots])

  useEffect(() => {
    if (!latestSnapshot) return
    const latestUpdate = latestSnapshot.updatedAt || latestSnapshot.createdAt || ''
    if (!latestSeenUpdateRef.current) {
      latestSeenUpdateRef.current = latestUpdate
      setSelectedDate(latestSnapshot.snapshotDate)
      return
    }
    if (latestUpdate > latestSeenUpdateRef.current) {
      latestSeenUpdateRef.current = latestUpdate
      setSelectedDate(latestSnapshot.snapshotDate)
    }
  }, [latestSnapshot])

  const dates = useMemo(() => {
    const uniqueDates = Array.from(new Set([todayKey(), selectedDate, ...storeSnapshots.map((snapshot) => snapshot.snapshotDate)]))
    return uniqueDates.sort((a, b) => b.localeCompare(a))
  }, [selectedDate, storeSnapshots])

  const visibleSnapshots = useMemo(() => (
    storeSnapshots.filter((snapshot) => snapshot.snapshotDate === selectedDate)
  ), [selectedDate, storeSnapshots])

  const totals = useMemo(() => {
    const totalCommission = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.commission, 0)
    const totalCommissionOpportunity = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.commissionOpportunity, 0)
    const totalAccessories = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.accessories, 0)
    const totalAccessoryGoal = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.accessoryGoal, 0)
    const totalVoiceLines = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.voiceLines, 0)
    const totalVoiceLinesGoal = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.voiceLinesGoal, 0)
    const totalBts = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.bts, 0)
    const totalBtsGoal = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.btsGoal, 0)
    const totalRevenue = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.revenue, 0)
    const totalRevenueGoal = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.revenueGoal, 0)
    const averageRevenue = visibleSnapshots.length ? totalRevenue / visibleSnapshots.length : 0
    const totalVaf = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.vaf, 0)
    const totalVafGoal = visibleSnapshots.reduce((sum, snapshot) => sum + snapshot.vafGoal, 0)
    const averageVaf = visibleSnapshots.length ? totalVaf / visibleSnapshots.length : 0
    return {
      totalCommission,
      totalCommissionOpportunity,
      totalAccessories,
      totalAccessoryGoal,
      totalVoiceLines,
      totalVoiceLinesGoal,
      totalBts,
      totalBtsGoal,
      totalRevenue,
      totalRevenueGoal,
      averageRevenue,
      totalVaf,
      totalVafGoal,
      averageVaf,
    }
  }, [visibleSnapshots])

  const mtdTotals = useMemo(() => {
    const month = monthKey(selectedDate)
    const monthSnapshots = storeSnapshots.filter((snapshot) => (
      snapshot.snapshotDate.startsWith(month)
      && snapshot.snapshotDate <= selectedDate
    ))
    return {
      commission: monthSnapshots.reduce((sum, snapshot) => sum + snapshot.commission, 0),
      commissionOpportunity: monthSnapshots.reduce((sum, snapshot) => sum + snapshot.commissionOpportunity, 0),
      accessories: monthSnapshots.reduce((sum, snapshot) => sum + snapshot.accessories, 0),
      revenue: monthSnapshots.reduce((sum, snapshot) => sum + snapshot.revenue, 0),
      vaf: monthSnapshots.reduce((sum, snapshot) => sum + snapshot.vaf, 0),
      voiceLines: monthSnapshots.reduce((sum, snapshot) => sum + snapshot.voiceLines, 0),
      bts: monthSnapshots.reduce((sum, snapshot) => sum + snapshot.bts, 0),
    }
  }, [selectedDate, storeSnapshots])

  const summaryCards = useMemo(() => {
    const details = summaryMode === 'daily'
      ? 'selected day'
      : summaryMode === 'mtd'
        ? 'month to date'
        : 'needed daily'
    const valueFor = (daily: number, mtd: number, need: number, money?: boolean) => {
      const value = summaryMode === 'daily' ? daily : summaryMode === 'mtd' ? mtd : need
      return formatMetricValue(value, money)
    }

    return [
      {
        label: 'Commission capture',
        value: summaryMode === 'need'
          ? formatMoney(Math.max(0, totals.totalCommissionOpportunity - totals.totalCommission))
          : formatGoalPercent(capturePercent(
            summaryMode === 'daily' ? totals.totalCommission : mtdTotals.commission,
            summaryMode === 'daily' ? totals.totalCommissionOpportunity : mtdTotals.commissionOpportunity
          )),
        detail: summaryMode === 'need' ? 'open opportunity' : details,
        status: capturePercent(
          summaryMode === 'daily' ? totals.totalCommission : mtdTotals.commission,
          summaryMode === 'daily' ? totals.totalCommissionOpportunity : mtdTotals.commissionOpportunity
        ),
      },
      {
        label: 'Accessory',
        value: valueFor(totals.totalAccessories, mtdTotals.accessories, eomDailyNeed(mtdTotals.accessories, totals.totalAccessoryGoal, selectedDate), true),
        detail: details,
        status: goalPercent(totals.totalAccessories, totals.totalAccessoryGoal),
      },
      {
        label: 'Revenue Avg',
        value: valueFor(totals.averageRevenue, mtdTotals.revenue, eomDailyNeed(mtdTotals.revenue, totals.totalRevenueGoal, selectedDate), true),
        detail: details,
        status: goalPercent(totals.totalRevenue, totals.totalRevenueGoal),
      },
      {
        label: 'Voice lines',
        value: valueFor(totals.totalVoiceLines, mtdTotals.voiceLines, eomDailyNeed(mtdTotals.voiceLines, totals.totalVoiceLinesGoal, selectedDate)),
        detail: details,
        status: goalPercent(totals.totalVoiceLines, totals.totalVoiceLinesGoal),
      },
      {
        label: 'VAF Avg',
        value: valueFor(totals.averageVaf, mtdTotals.vaf, eomDailyNeed(mtdTotals.vaf, totals.totalVafGoal, selectedDate), true),
        detail: details,
        status: goalPercent(totals.totalVaf, totals.totalVafGoal),
      },
      {
        label: 'BTS',
        value: valueFor(totals.totalBts, mtdTotals.bts, eomDailyNeed(mtdTotals.bts, totals.totalBtsGoal, selectedDate)),
        detail: details,
        status: goalPercent(totals.totalBts, totals.totalBtsGoal),
      },
    ]
  }, [mtdTotals, selectedDate, summaryMode, totals])

  const addSnapshotForEmployee = (employee: Employee, sortOrder: number) => {
    addSnapshot({
      storeId: normalizedStoreId,
      snapshotDate: selectedDate,
      employeeName: employee.name,
      commission: 0,
      commissionOpportunity: 0,
      accessories: 0,
      accessoryGoal: storeGoalDefaults.accessoryGoal,
      revenue: 0,
      revenueGoal: storeGoalDefaults.revenueGoal,
      vaf: 0,
      vafGoal: storeGoalDefaults.vafGoal,
      voiceLines: 0,
      voiceLinesGoal: storeGoalDefaults.voiceLinesGoal,
      bts: 0,
      btsGoal: storeGoalDefaults.btsGoal,
      notes: '',
      sortOrder,
      updatedBy: accessLabel,
    })
    setLastSavedAt(new Date().toISOString())
  }

  const addRow = () => {
    const assignedNames = new Set(visibleSnapshots.map((snapshot) => snapshot.employeeName.trim().toLowerCase()).filter(Boolean))
    const employee = commissionableEmployees.find((item) => !assignedNames.has(item.name.trim().toLowerCase())) ?? commissionableEmployees[0]
    if (!employee) return
    addSnapshotForEmployee(employee, visibleSnapshots.length)
  }

  const addMissingRows = () => {
    const assignedNames = new Set(visibleSnapshots.map((snapshot) => snapshot.employeeName.trim().toLowerCase()).filter(Boolean))
    const missingEmployees = commissionableEmployees.filter((employee) => !assignedNames.has(employee.name.trim().toLowerCase()))
    missingEmployees.forEach((employee, index) => addSnapshotForEmployee(employee, visibleSnapshots.length + index))
  }

  const markSaved = (savedId?: SaveFieldId) => {
    if (!savedId) return
    setSavedField(savedId)
    if (savedFieldTimerRef.current) window.clearTimeout(savedFieldTimerRef.current)
    savedFieldTimerRef.current = window.setTimeout(() => setSavedField(''), 1400)
  }

  const updateRow = (snapshot: CommissionSnapshot, updates: Partial<CommissionSnapshot>, savedId?: SaveFieldId) => {
    updateSnapshot(snapshot.id, {
      ...updates,
      storeId: snapshot.storeId,
      updatedBy: accessLabel,
    })
    setLastSavedAt(new Date().toISOString())
    markSaved(savedId)
  }

  const updateNumber = (snapshot: CommissionSnapshot, field: NumberField, value: string, savedId: SaveFieldId) => {
    updateRow(snapshot, { [field]: parseMetric(value) } as Partial<CommissionSnapshot>, savedId)
  }

  // Always the newest board, whichever date is on screen.
  const latestBoard = useMemo(() => latestCommissionBoard(storeSnapshots, todayKey()), [storeSnapshots])
  const dealer = getDealerInfo(normalizedStoreId)

  const captureLatest = async () => {
    if (!sheetRef.current || !latestBoard || capturing) return
    setCapturing(true)
    setCaptureError('')
    try {
      setCaptureImage(await renderImage(sheetRef.current, `${normalizedStoreId}-commissions-${latestBoard.date}.png`, LETTER_PIXEL_RATIO))
    } catch {
      setCaptureError('Could not create the commission image. Try again.')
    } finally {
      setCapturing(false)
    }
  }

  const refreshSnapshots = async () => {
    setRefreshing(true)
    try {
      const freshSnapshots = await dbGetCommissionSnapshots(normalizedStoreId)
      useCommissionSnapshotStore.setState((state) => ({
        snapshots: sortCommissionSnapshots([
          ...state.snapshots.filter((snapshot) => normalizeStoreId(snapshot.storeId ?? '') !== normalizedStoreId),
          ...freshSnapshots,
        ]),
      }))
      setLastSavedAt(new Date().toISOString())
    } finally {
      setRefreshing(false)
    }
  }

  const openGoalModal = () => {
    const defaults = readStoreGoalDefaults(normalizedStoreId)
    setStoreGoalDefaults(defaults)
    setGoalDraft(defaults)
    setGoalModalOpen(true)
  }

  const saveStoreGoals = () => {
    const previousDefaults = storeGoalDefaults
    const nextDefaults = normalizeStoreGoalDefaults(goalDraft)
    saveStoreGoalDefaults(normalizedStoreId, nextDefaults)
    setStoreGoalDefaults(nextDefaults)
    visibleSnapshots.forEach((snapshot) => {
      const updates = STORE_GOAL_FIELDS.reduce((patch, field) => {
        const currentValue = snapshot[field]
        if (currentValue === 0 || currentValue === previousDefaults[field]) {
          patch[field] = nextDefaults[field]
        }
        return patch
      }, {} as Partial<Pick<CommissionSnapshot, StoreGoalField>>)
      if (Object.keys(updates).length > 0) updateRow(snapshot, updates)
    })
    setGoalModalOpen(false)
    setLastSavedAt(new Date().toISOString())
  }

  const missingEmployeeCount = commissionableEmployees.length - new Set(
    visibleSnapshots.map((snapshot) => snapshot.employeeName.trim().toLowerCase()).filter(Boolean)
  ).size

  return (
    <div className="performance-suite commission-performance-page flex h-full flex-col overflow-hidden">
      <ModuleHeader
        title="Commissions"
        meta={[
          formatDateLabel(selectedDate, { weekday: 'long', month: 'short', day: 'numeric' }),
          (lastSavedAt || visibleSnapshots[0]?.updatedAt) && `updated ${formatTimeLabel(lastSavedAt || visibleSnapshots[0]?.updatedAt)}`,
          !canEdit && 'read-only',
        ].filter(Boolean).join(', ')}
        actions={
          <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center lg:justify-end">
            <div className="flex items-center gap-1.5">
              <Button size="icon" variant="secondary" onClick={() => setSelectedDate(addDays(selectedDate, -1))} aria-label="Previous day">
                <ChevronLeft size={15} />
              </Button>
              <div className="w-40"><Input
                aria-label="Board date"
                type="date"
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value || todayKey())}
              /></div>
              <Button size="icon" variant="secondary" onClick={() => setSelectedDate(addDays(selectedDate, 1))} aria-label="Next day">
                <ChevronRight size={15} />
              </Button>
            </div>
            <div className="w-full md:w-40"><Select
              aria-label="Saved boards"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              
            >
              {dates.map((date) => (
                <option key={date} value={date}>
                  {formatDateLabel(date)}
                </option>
              ))}
            </Select></div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<RefreshCw size={15} />} loading={refreshing} onClick={refreshSnapshots}>
                Refresh
              </Button>
              <Button variant="secondary" icon={<Camera size={15} />} loading={capturing} onClick={captureLatest} disabled={!latestBoard}>
                Capture
              </Button>
              {canEdit && (
                <>
                <Button variant="accent" icon={<Target size={15} />} onClick={openGoalModal}>
                  Store goals
                </Button>
                <Button variant="secondary" icon={<Users size={15} />} onClick={addMissingRows} disabled={missingEmployeeCount <= 0}>
                  Add team
                </Button>
                <Button variant="primary" icon={<Plus size={15} />} onClick={addRow} disabled={commissionableEmployees.length === 0}>
                  Add row
                </Button>
                </>
              )}
            </div>
          </div>
        }
      />

      {latestBoard && (
        <CommissionSheet
          ref={sheetRef}
          rows={latestBoard.rows}
          date={latestBoard.date}
          store={[dealer?.nickname, dealer?.location, normalizedStoreId].filter(Boolean).join(', ')}
        />
      )}
      <ImagePreview
        image={captureImage}
        title={latestBoard ? `Commissions, ${formatDateLabel(latestBoard.date)}` : 'Commissions'}
        letterLandscape
        onClose={() => setCaptureImage(null)}
      />

      <div className="performance-content flex-1 overflow-y-auto px-4 pb-8 sm:px-5 lg:px-7">
        {captureError && <InlineNotice tone="danger" title="Commission image">{captureError}</InlineNotice>}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <SegmentedControl
            label="Store totals"
            value={summaryMode}
            onChange={setSummaryMode}
            options={[{ value: 'daily', label: 'Day' }, { value: 'mtd', label: 'Month to date' }, { value: 'need', label: 'Needed per day' }]}
          />
          {canEdit && (
            <SegmentedControl
              label="Entry layout"
              className="ml-auto"
              value={entryView}
              onChange={setEntryView}
              options={[{ value: 'cards', label: 'Cards' }, { value: 'table', label: 'Table' }]}
            />
          )}
        </div>

        <div className="mb-5 grid grid-cols-2 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 md:grid-cols-3 xl:grid-cols-6">
          {summaryCards.map((card) => (
            <MetricSummary
              key={card.label}
              label={card.label}
              value={card.value}
              detail={card.detail}
              status={card.status}
            />
          ))}
        </div>

        {canEdit && commissionableEmployees.length === 0 && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-xs text-[var(--status-warn-text)]">
            <Users size={14} />
            Add store employees first. Store Manager and Retail Store Manager roles are excluded from commission snapshots.
          </div>
        )}

        {entryView === 'table' && canEdit && visibleSnapshots.length > 0 ? (
          <BulkEntryTable
            snapshots={visibleSnapshots}
            canEdit={canEdit}
            commissionableEmployees={commissionableEmployees}
            savedField={savedField}
            onUpdateRow={updateRow}
            onUpdateNumber={updateNumber}
            onRemove={(snapshot) => removeSnapshot(snapshot.id)}
          />
        ) : (
          <div className="space-y-3">
            {visibleSnapshots.map((snapshot) => {
              const notesSaved = savedField === saveFieldId(snapshot.id, 'notes')

              return (
            <section key={snapshot.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <RepHeader
                snapshot={snapshot}
                canEdit={canEdit}
                commissionableEmployees={commissionableEmployees}
                onUpdate={(updates, savedId) => updateRow(snapshot, updates, savedId)}
                onRemove={() => removeSnapshot(snapshot.id)}
                savedField={savedField}
              />
              <div className={cn('grid grid-cols-2 md:grid-cols-3', canEdit ? '2xl:grid-cols-6' : 'xl:grid-cols-6')}>
                <CommissionCell snapshot={snapshot} canEdit={canEdit} onUpdateNumber={updateNumber} savedField={savedField} />
                {BOARD_METRICS.map((metric) => (
                  <MetricCell
                    key={metric.key}
                    snapshot={snapshot}
                    metric={metric}
                    canEdit={canEdit}
                    onUpdateNumber={updateNumber}
                    savedField={savedField}
                  />
                ))}
              </div>
              {canEdit ? (
                <div className="relative px-4 pb-4 pt-1">
                  <Textarea
                    aria-label={`${snapshot.employeeName || 'Rep'} notes`}
                    data-commission-editor="true"
                    defaultValue={snapshot.notes}
                    rows={1}
                    onBlur={(event) => updateRow(snapshot, { notes: event.target.value }, saveFieldId(snapshot.id, 'notes'))}
                    onKeyDown={handleNotesEditorKeyDown}
                    placeholder="Coaching notes, promos, follow-ups"
                    className={cn(notesSaved && 'border-[var(--status-good-border)] focus:border-[var(--status-good-border)]')}
                  />
                  <span className="pointer-events-none absolute right-7 top-4"><SavedCheck show={notesSaved} /></span>
                </div>
              ) : snapshot.notes && (
                <p className="whitespace-pre-wrap border-t border-[var(--border)] px-4 py-3 text-sm text-[var(--text-secondary)]">{snapshot.notes}</p>
              )}
            </section>
              )
            })}
          </div>
        )}

          {visibleSnapshots.length === 0 && (
            <EmptyState
              icon={<CalendarDays size={22} />}
              title="No commission snapshot for this date"
              description={canEdit ? 'Create one row or add the full eligible team to begin today’s board.' : 'A manager has not published the commission board for this date yet.'}
              action={canEdit && commissionableEmployees.length > 0 ? (
                <div className="mt-4 flex justify-center gap-2">
                  <Button variant="accent" icon={<Target size={15} />} onClick={openGoalModal}>
                    Store goals
                  </Button>
                  <Button variant="secondary" icon={<Users size={15} />} onClick={addMissingRows}>
                    Add team
                  </Button>
                  <Button variant="primary" icon={<Plus size={15} />} onClick={addRow}>
                    Add row
                  </Button>
                </div>
              ) : undefined}
            />
          )}
      </div>

      <Modal open={goalModalOpen} onClose={() => setGoalModalOpen(false)} title="Store commission goals" size="md">
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            These goals apply to this store's new rows and update existing rows only when that rep goal is blank or still matches the previous store default.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {BOARD_METRICS.map((metric) => (
              <Input
                key={metric.goalKey}
                label={`${metric.label} Goal`}
                inputMode="decimal"
                value={goalDraft[metric.goalKey] || ''}
                onChange={(event) => setGoalDraft((draft) => ({
                  ...draft,
                  [metric.goalKey]: parseMetric(event.target.value),
                }))}
                className="tabular-nums"
                placeholder={metric.money ? '$0' : '0'}
              />
            ))}
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            Rep-specific edited goals are preserved. To make a rep follow the store default again, clear that rep's goal back to 0 before saving store goals.
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setGoalModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" icon={<Target size={15} />} onClick={saveStoreGoals}>
              Save goals
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
