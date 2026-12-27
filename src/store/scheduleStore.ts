import { useMemo } from 'react'
import { create } from 'zustand'
import { format } from 'date-fns'
import {
  dbInsertEmployee, dbUpdateEmployee, dbDeleteEmployee,
  dbInsertShift, dbUpdateShift, dbDeleteShift, dbInsertShifts, dbDeleteShifts,
} from '../lib/supabase'
import { currentStoreId } from './currentStoreId'

export type ShiftType = string

export interface Employee {
  id: string
  storeId?: string
  name: string
  role: string
  color: string
  sortOrder?: number
  avatar?: string
  /** False once someone has left. */
  active?: boolean
}

export interface Shift {
  id: string
  storeId?: string
  employeeId: string
  date: string        // YYYY-MM-DD
  startTime: string   // HH:mm
  endTime: string     // HH:mm
  type: ShiftType
  note?: string
}

interface ScheduleState {
  employees: Employee[]
  shifts: Shift[]
  selectedDate: string
  isLoaded: boolean

  _init: (employees: Employee[], shifts: Shift[]) => void

  addEmployee: (emp: Omit<Employee, 'id'>) => void
  updateEmployee: (id: string, updates: Partial<Employee>) => void
  removeEmployee: (id: string) => void
  reorderEmployees: (employees: Employee[]) => void

  addShift: (shift: Omit<Shift, 'id'>) => void
  updateShift: (id: string, updates: Partial<Shift>) => void
  removeShift: (id: string) => void
  addShifts: (shifts: Omit<Shift, 'id'>[]) => void
  removeShifts: (ids: string[]) => void
  /** Confirms each save before updating the screen. Throws when one fails. */
  importShifts: (shifts: Omit<Shift, 'id'>[], replaceIds: string[]) => Promise<void>

  setSelectedDate: (date: string) => void
  getShiftsForDate: (date: string) => Shift[]
  getShiftsForEmployee: (employeeId: string) => Shift[]
  getShiftsForWeek: (weekStart: string) => Shift[]
}

const today = format(new Date(), 'yyyy-MM-dd')

export const useScheduleStore = create<ScheduleState>()((set, get) => ({
  employees: [],
  shifts: [],
  selectedDate: today,
  isLoaded: false,

  _init: (employees, shifts) => set({ employees, shifts, isLoaded: true }),

  addEmployee: (emp) => {
    const storeId = currentStoreId()
    const newEmp: Employee = { ...emp, id: crypto.randomUUID(), storeId, sortOrder: get().employees.length }
    set((s) => ({ employees: [...s.employees, newEmp] }))
    dbInsertEmployee(newEmp, storeId)
  },

  updateEmployee: (id, updates) => {
    set((s) => ({ employees: s.employees.map((e) => (e.id === id ? { ...e, ...updates } : e)) }))
    dbUpdateEmployee(id, updates)
  },

  removeEmployee: (id) => {
    set((s) => ({
      employees: s.employees.filter((e) => e.id !== id),
      shifts: s.shifts.filter((sh) => sh.employeeId !== id),
    }))
    dbDeleteEmployee(id)
  },

  reorderEmployees: (employees) => {
    // Anyone hidden from the list being sorted has to stay in the store.
    const listed = new Set(employees.map((employee) => employee.id))
    const rest = get().employees.filter((employee) => !listed.has(employee.id))
    const ordered = [...employees, ...rest].map((employee, index) => ({ ...employee, sortOrder: index }))
    set({ employees: ordered })
    ordered.forEach((employee) => dbUpdateEmployee(employee.id, { sortOrder: employee.sortOrder }))
  },

  addShift: (shift) => {
    const storeId = currentStoreId()
    const newShift: Shift = { ...shift, id: crypto.randomUUID(), storeId }
    set((s) => ({ shifts: [...s.shifts, newShift] }))
    dbInsertShift(newShift, storeId)
  },

  updateShift: (id, updates) => {
    set((s) => ({ shifts: s.shifts.map((sh) => (sh.id === id ? { ...sh, ...updates } : sh)) }))
    dbUpdateShift(id, updates)
  },

  removeShift: (id) => {
    set((s) => ({ shifts: s.shifts.filter((sh) => sh.id !== id) }))
    dbDeleteShift(id)
  },

  addShifts: (shifts) => {
    const storeId = currentStoreId()
    const newShifts: Shift[] = shifts.map((shift) => ({ ...shift, id: crypto.randomUUID(), storeId }))
    set((s) => ({ shifts: [...s.shifts, ...newShifts] }))
    newShifts.forEach((shift) => dbInsertShift(shift, storeId))
  },

  removeShifts: (ids) => {
    if (ids.length === 0) return
    const idSet = new Set(ids)
    set((s) => ({ shifts: s.shifts.filter((sh) => !idSet.has(sh.id)) }))
    ids.forEach(dbDeleteShift)
  },

  importShifts: async (shifts, replaceIds) => {
    const storeId = currentStoreId()
    const newShifts: Shift[] = shifts.map((shift) => ({ ...shift, id: crypto.randomUUID(), storeId }))
    // New ones go in first, so a failure never leaves a day empty.
    if (newShifts.length) {
      await dbInsertShifts(newShifts, storeId)
      const added = new Set(newShifts.map((shift) => shift.id))
      // The live feed may have delivered some of these already.
      set((s) => ({ shifts: [...s.shifts.filter((sh) => !added.has(sh.id)), ...newShifts] }))
    }
    if (replaceIds.length) {
      await dbDeleteShifts(replaceIds, storeId)
      const removed = new Set(replaceIds)
      set((s) => ({ shifts: s.shifts.filter((sh) => !removed.has(sh.id)) }))
    }
  },

  setSelectedDate: (date) => set({ selectedDate: date }),

  getShiftsForDate: (date) => get().shifts.filter((s) => s.date === date),
  getShiftsForEmployee: (employeeId) => get().shifts.filter((s) => s.employeeId === employeeId),
  getShiftsForWeek: (weekStart) => {
    const start = new Date(weekStart)
    const end   = new Date(weekStart)
    end.setDate(end.getDate() + 7)
    return get().shifts.filter((s) => {
      const d = new Date(s.date)
      return d >= start && d < end
    })
  },
}))

/** People who still work here. Use the full list to look up names on past shifts. */
export function useActiveEmployees() {
  const employees = useScheduleStore((s) => s.employees)
  return useMemo(() => employees.filter((employee) => employee.active !== false), [employees])
}
