import { useScheduleStore, type Employee } from '../store/scheduleStore'
import { localDateKey } from './utils'

/** Hides someone from the schedule and pickers. Their history stays. */
export function markInactive(employee: Employee) {
  const { shifts, updateEmployee } = useScheduleStore.getState()
  const upcoming = shifts.filter((shift) => shift.employeeId === employee.id && shift.date >= localDateKey()).length
  if (upcoming > 0 && !window.confirm(
    `${employee.name} still has ${upcoming} upcoming shift${upcoming === 1 ? '' : 's'}. They stay on the schedule until you remove them. Mark inactive?`,
  )) return false
  updateEmployee(employee.id, { active: false })
  return true
}

/** Permanent, so it is only offered for inactive people and always asks. */
export function deleteEmployee(employee: Employee) {
  const { shifts, removeEmployee } = useScheduleStore.getState()
  const count = shifts.filter((shift) => shift.employeeId === employee.id).length
  if (!window.confirm(`Delete ${employee.name} for good? This also deletes ${count} shift${count === 1 ? '' : 's'} and cannot be undone.`)) return
  removeEmployee(employee.id)
}
