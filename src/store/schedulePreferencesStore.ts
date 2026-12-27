import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type WeekStartDay = 0 | 1 | 2 | 3 | 4 | 5 | 6

interface SchedulePreferencesState {
  weekStartsOn: WeekStartDay
  showShiftNames: boolean
  showShiftNotes: boolean
  showEmployeeRoles: boolean
  compactSchedule: boolean
  setWeekStartsOn: (day: WeekStartDay) => void
  setShowShiftNames: (show: boolean) => void
  setShowShiftNotes: (show: boolean) => void
  setShowEmployeeRoles: (show: boolean) => void
  setCompactSchedule: (compact: boolean) => void
}

export const WEEKDAY_OPTIONS: { value: WeekStartDay; label: string }[] = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
]

export const useSchedulePreferencesStore = create<SchedulePreferencesState>()(
  persist(
    (set) => ({
      weekStartsOn: 0,
      showShiftNames: true,
      showShiftNotes: true,
      showEmployeeRoles: true,
      compactSchedule: false,
      setWeekStartsOn: (day) => set({ weekStartsOn: day }),
      setShowShiftNames: (show) => set({ showShiftNames: show }),
      setShowShiftNotes: (show) => set({ showShiftNotes: show }),
      setShowEmployeeRoles: (show) => set({ showEmployeeRoles: show }),
      setCompactSchedule: (compact) => set({ compactSchedule: compact }),
    }),
    {
      name: 'luna-schedule-preferences',
      version: 2,
      // Company weeks moved from Thursday-Wednesday to Sunday-Saturday.
      migrate: (saved, version) => {
        const state = saved as SchedulePreferencesState
        return version < 2 && state.weekStartsOn === 4 ? { ...state, weekStartsOn: 0 as WeekStartDay } : state
      },
    }
  )
)
