import { describe, expect, it } from 'vitest'
import type { ScheduleBlock } from '../store/scheduleBlocksStore'
import type { Shift } from '../store/scheduleStore'
import {
  findSheetWeek, matchEmployee, planImport, rowsFromReading, sheetDateKey, shiftName, validShiftTimes,
  type ImportRow, type SheetReading,
} from './scheduleImport'

const columns: SheetReading['columns'] = [
  { weekday: 'sun', dayOfMonth: 27 }, { weekday: 'mon', dayOfMonth: 28 }, { weekday: 'tue', dayOfMonth: 29 },
  { weekday: 'wed', dayOfMonth: 30 }, { weekday: 'thu', dayOfMonth: 31 }, { weekday: 'fri', dayOfMonth: 1 },
  { weekday: 'sat', dayOfMonth: null },
]
const week = new Date(2026, 11, 27, 12)
const row = (patch: Partial<ImportRow> = {}): ImportRow => ({
  id: '1', person: 'Ana Maria Lopez', weekday: 'mon', start: '09:30', end: '16:00', label: '', check: '', include: true, ...patch,
})
const shift = (patch: Partial<Shift> = {}): Shift => ({
  id: 's1', employeeId: 'ana', date: '2026-12-28', startTime: '10:00', endTime: '18:00', type: 'Mid', ...patch,
})

describe('sheet week', () => {
  it('finds a week that crosses the new year, with one heading covered', () => {
    for (const today of [new Date(2026, 11, 24), new Date(2026, 11, 27), new Date(2027, 0, 5)]) {
      expect(sheetDateKey(findSheetWeek(columns, today)!, 'sat')).toBe('2027-01-02')
    }
  })
  it('gives up when no nearby week fits or no number was read', () => {
    expect(findSheetWeek(columns, new Date(2026, 5, 1))).toBeNull()
    expect(findSheetWeek(columns.map((c) => ({ ...c, dayOfMonth: null })), week)).toBeNull()
    expect(findSheetWeek([], week)).toBeNull()
  })
  it('handles sheets that start on Monday', () => {
    const monday = findSheetWeek([...columns.slice(1), { weekday: 'sun', dayOfMonth: 3 }], week)!
    expect(sheetDateKey(monday, 'sun')).toBe('2027-01-03')
  })
})

describe('employee matching', () => {
  const staff = [
    { id: 'ana', name: 'Ana López' }, { id: 'jr', name: 'Robert Diaz' }, { id: 'kim', name: 'Kim' }, { id: 'sam', name: 'Sam Whitfield' },
  ]
  it('ignores accents, middle names, suffixes and one wrong letter', () => {
    expect(matchEmployee('Ana Maria Lopez', staff)).toBe('ana')
    expect(matchEmployee('Robert Jr Diaz', staff)).toBe('jr')
    expect(matchEmployee('Sam Whitfeld', staff)).toBe('sam')
    expect(matchEmployee('Kim Park', staff)).toBe('kim')
  })
  it('does not guess from a first name or between equals', () => {
    expect(matchEmployee('Robert A Stone', staff)).toBe('')
    expect(matchEmployee('Ana Lopez', [...staff, { id: 'ana2', name: 'Ana Lopez' }])).toBe('')
  })
})

describe('shift details', () => {
  const block = (name: string, startTime: string, endTime: string, sortOrder: number) => ({ id: name, name, startTime, endTime, sortOrder, note: '', color: '' }) as ScheduleBlock
  const blocks = [block('Sunday', '11:30', '18:30', 0), block('PT Mid', '11:30', '18:30', 1)]
  it('uses the block for that weekday', () => {
    expect(shiftName(row({ weekday: 'sun', start: '11:30', end: '18:30' }), blocks).type).toBe('Sunday')
    expect(shiftName(row({ start: '11:30', end: '18:30', label: 'Training' }), blocks)).toEqual({ type: 'PT Mid', note: 'Training' })
    expect(shiftName(row({ label: 'Non-Selling' }), blocks)).toEqual({ type: 'Non-Selling', note: '' })
    expect(shiftName(row(), blocks).type).toBe('Custom')
  })
  it('accepts close hours, but never another weekday\'s block', () => {
    expect(shiftName(row({ start: '11:00', end: '18:00' }), blocks).type).toBe('PT Mid')
    expect(shiftName(row({ start: '11:00', end: '18:00' }), blocks.slice(0, 1)).type).toBe('Custom')
    expect(shiftName(row({ start: '11:00', end: '18:00', label: 'Non-Selling' }), blocks).type).toBe('Non-Selling')
  })
  it('rejects impossible hours', () => {
    expect(validShiftTimes('09:30', '16:00')).toBe(true)
    for (const [start, end] of [['16:00', '09:30'], ['', '16:00'], ['9:30', '16:00'], ['05:00', '20:00'], ['25:00', '26:00']]) {
      expect(validShiftTimes(start, end)).toBe(false)
    }
  })
  it('sets other stores aside', () => {
    const base = { weekday: 'mon' as const, start: '09:30', end: '16:00', label: '', check: '' }
    const result = rowsFromReading({ found: true, storeLabel: '', columns, people: [
      { name: 'A', shifts: [{ ...base, otherStore: '' }] }, { name: 'B', shifts: [{ ...base, otherStore: 'Lakeside' }] }, { name: 'C', shifts: [] },
    ] })
    expect(result.rows.map((item) => item.person)).toEqual(['A'])
    expect(result.elsewhere).toEqual([{ person: 'B', store: 'Lakeside' }])
  })
})

describe('import plan', () => {
  const people = { 'Ana Maria Lopez': 'ana' }
  it('replaces different hours and leaves everything else alone', () => {
    const plan = planImport([row()], people, week, [shift(), shift({ id: 's2', employeeId: 'sam' }), shift({ id: 's3', date: '2026-12-21' })])
    expect(plan.add).toHaveLength(1)
    expect(plan.removeIds).toEqual(['s1'])
    expect(plan.untouched).toBe(1)
  })
  it('adds nothing twice', () => {
    const plan = planImport([row()], people, week, [shift({ startTime: '09:30', endTime: '16:00' })])
    expect(plan.add).toHaveLength(0)
    expect(plan.removeIds).toEqual([])
  })
  it('keeps both halves of a split day on a second import', () => {
    const rows = [row({ end: '12:00' }), row({ id: '2', start: '14:00', end: '18:00' })]
    const plan = planImport(rows, people, week, [shift({ startTime: '09:30', endTime: '12:00' }), shift({ id: 's2', startTime: '14:00', endTime: '18:00' })])
    expect(plan.add).toHaveLength(0)
    expect(plan.removeIds).toEqual([])
  })
  it('leaves out unticked, unmatched and invalid shifts, and removes nothing for them', () => {
    const plan = planImport([row({ include: false }), row({ id: '2', person: 'Someone' }), row({ id: '3', end: '' })], people, week, [shift()])
    expect(plan.add).toHaveLength(0)
    expect(plan.removeIds).toEqual([])
    expect(plan.invalid).toBe(1)
  })
})
