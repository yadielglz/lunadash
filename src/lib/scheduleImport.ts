import { localDateKey, timeToMinutes } from './utils'
import type { Employee, Shift } from '../store/scheduleStore'
import type { ScheduleBlock } from '../store/scheduleBlocksStore'

export const SHEET_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type SheetDay = (typeof SHEET_DAYS)[number]

/** What the photo reader returns: a plain copy of the printed sheet. */
export interface SheetReading {
  found: boolean
  storeLabel: string
  columns: { weekday: SheetDay; dayOfMonth: number | null }[]
  people: {
    name: string
    shifts: { weekday: SheetDay; start: string; end: string; label: string; otherStore: string; check: string }[]
  }[]
}

export interface ImportRow {
  id: string
  person: string
  weekday: SheetDay
  start: string
  end: string
  label: string
  check: string
  include: boolean
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv'])

function plusDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12)
}

/** First day of the date's week, for a sheet whose first column is `firstDay`. */
export function sheetWeekStart(date: Date, firstDay: SheetDay = 'sun') {
  return plusDays(date, -((date.getDay() - SHEET_DAYS.indexOf(firstDay) + 7) % 7))
}

/**
 * Sheets print "Sun 27" with no month. Finds the week nearest today whose day
 * numbers agree with every heading that could be read; null when none does.
 */
export function findSheetWeek(columns: SheetReading['columns'], today = new Date()): Date | null {
  if (!columns.some((column) => column.dayOfMonth !== null)) return null
  const firstDay = columns[0].weekday
  const current = sheetWeekStart(today, firstDay)
  for (const weeks of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, 6, 7, 8]) {
    const start = plusDays(current, weeks * 7)
    const matches = columns.every((column) => (
      column.dayOfMonth === null || dateInWeek(start, column.weekday).getDate() === column.dayOfMonth
    ))
    if (matches) return start
  }
  return null
}

function dateInWeek(start: Date, weekday: SheetDay) {
  return plusDays(start, (SHEET_DAYS.indexOf(weekday) - start.getDay() + 7) % 7)
}

export function sheetDateKey(start: Date, weekday: SheetDay) {
  return localDateKey(dateInWeek(start, weekday))
}

function nameParts(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter((part) => part.length > 1 && !NAME_SUFFIXES.has(part))
}

/** Same word, or one letter off in a longer one. */
function sameWord(a: string, b: string) {
  if (a === b) return true
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i += 1
  const [restA, restB] = [a.slice(i), b.slice(i)]
  return restA.slice(1) === restB.slice(1) || restA.slice(1) === restB || restA === restB.slice(1)
}

/** Matches a printed name to one employee, or none if it is unclear. */
export function matchEmployee(printed: string, employees: Pick<Employee, 'id' | 'name'>[]): string {
  const sheet = nameParts(printed)
  const scored = employees.map((employee) => {
    const parts = nameParts(employee.name)
    const shared = parts.filter((part) => sheet.some((word) => sameWord(word, part))).length
    // A first name alone counts only when that is all the app has.
    return { id: employee.id, score: shared >= 2 || (parts.length === 1 && shared === 1) ? shared : 0 }
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score)
  if (!scored.length || scored[0].score === scored[1]?.score) return ''
  return scored[0].id
}

export function validShiftTimes(start: string, end: string) {
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/
  if (!clock.test(start) || !clock.test(end)) return false
  const minutes = timeToMinutes(end) - timeToMinutes(start)
  return minutes > 0 && minutes <= 14 * 60
}

/**
 * The saved block with these hours, preferring one named for that weekday.
 * Close hours count too (start within 30 minutes, end within an hour), since
 * coverage and colors depend on the block name.
 */
export function shiftName(row: Pick<ImportRow, 'weekday' | 'start' | 'end' | 'label'>, blocks: ScheduleBlock[]) {
  const day = DAY_NAMES[SHEET_DAYS.indexOf(row.weekday)]
  const candidates = blocks.flatMap((block) => {
    const name = block.name.toLowerCase()
    const forDay = name.includes(day)
    if (!forDay && DAY_NAMES.some((other) => name.includes(other))) return []
    const start = Math.abs(timeToMinutes(block.startTime) - timeToMinutes(row.start))
    const end = Math.abs(timeToMinutes(block.endTime) - timeToMinutes(row.end))
    return start <= 30 && end <= 60 ? [{ block, off: start + end, forDay }] : []
  }).sort((a, b) => a.off - b.off || Number(b.forDay) - Number(a.forDay) || a.block.sortOrder - b.block.sortOrder)
  const best = candidates[0]
  // Words printed on the sheet beat a block that is only close.
  if (!best || (row.label && best.off > 0)) return { type: row.label || 'Custom', note: '' }
  return { type: best.block.name, note: row.label }
}

/** Splits a reading into shifts to review and shifts printed for other stores. */
export function rowsFromReading(reading: SheetReading) {
  const rows: ImportRow[] = []
  const elsewhere: { person: string; store: string }[] = []
  reading.people.forEach((person, personIndex) => person.shifts.forEach((shift, index) => {
    if (shift.otherStore.trim()) {
      elsewhere.push({ person: person.name, store: shift.otherStore.trim() })
      return
    }
    rows.push({
      id: `${personIndex}-${index}`,
      person: person.name,
      weekday: shift.weekday,
      start: shift.start,
      end: shift.end,
      label: shift.label.trim(),
      check: shift.check.trim(),
      include: true,
    })
  }))
  return { rows, elsewhere }
}

export interface PlannedRow {
  row: ImportRow
  employeeId: string
  date: string
  valid: boolean
  /** The same hours are already in the schedule. */
  already: boolean
  /** Different hours already saved for that person and day. */
  replaces: Shift[]
}

export function planImport(
  rows: ImportRow[], people: Record<string, string>, weekStart: Date, shifts: Shift[],
) {
  const planned: PlannedRow[] = rows.map((row) => {
    const employeeId = people[row.person] ?? ''
    const date = sheetDateKey(weekStart, row.weekday)
    const sameDay = employeeId ? shifts.filter((shift) => shift.employeeId === employeeId && shift.date === date) : []
    // On split days, a saved shift that another line on the sheet confirms stays.
    const onSheet = (shift: Shift) => rows.some((other) => (
      other.include && people[other.person] === employeeId && other.weekday === row.weekday
      && other.start === shift.startTime && other.end === shift.endTime
    ))
    return {
      row, employeeId, date,
      valid: validShiftTimes(row.start, row.end),
      already: sameDay.some((shift) => shift.startTime === row.start && shift.endTime === row.end),
      replaces: sameDay.filter((shift) => !onSheet(shift)),
    }
  })
  const chosen = planned.filter((item) => item.row.include && item.employeeId)
  const seen = new Set<string>()
  const add = chosen.filter((item) => {
    const key = [item.employeeId, item.date, item.row.start, item.row.end].join('|')
    if (!item.valid || item.already || seen.has(key)) return false
    seen.add(key)
    return true
  })
  const removeIds = [...new Set(chosen.filter((item) => item.valid).flatMap((item) => item.replaces.map((shift) => shift.id)))]
  const dates = new Set(SHEET_DAYS.map((day) => sheetDateKey(weekStart, day)))
  const covered = new Set(chosen.map((item) => `${item.employeeId}|${item.date}`))
  return {
    planned,
    add,
    removeIds,
    invalid: chosen.filter((item) => !item.valid).length,
    /** Saved that week but not on the sheet. Left alone. */
    untouched: shifts.filter((shift) => dates.has(shift.date) && !covered.has(`${shift.employeeId}|${shift.date}`)).length,
  }
}
