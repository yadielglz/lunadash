import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addDays, format } from 'date-fns'
import { AlertTriangle, CalendarCheck, ImageUp, Info } from 'lucide-react'
import { Modal } from '../../ui/Modal'
import { Button } from '../../ui/Button'
import { Input, Select } from '../../ui/Input'
import { useActiveEmployees, useScheduleStore } from '../../../store/scheduleStore'
import { useScheduleBlocksStore } from '../../../store/scheduleBlocksStore'
import { useScheduleExceptionsStore } from '../../../store/scheduleExceptionsStore'
import { useEmployeeInsightsStore } from '../../../store/employeeInsightsStore'
import { currentStoreId } from '../../../store/currentStoreId'
import { cn, formatShiftTime } from '../../../lib/utils'
import { preparePhoto, readSchedulePhoto } from '../../../lib/schedulePhoto'
import {
  SHEET_DAYS, findSheetWeek, matchEmployee, planImport, rowsFromReading, sheetDateKey, sheetWeekStart, shiftName,
  type ImportRow, type PlannedRow, type SheetDay,
} from '../../../lib/scheduleImport'

type Review = {
  storeLabel: string
  firstDay: SheetDay
  rows: ImportRow[]
  elsewhere: { person: string; store: string }[]
  /** Printed name to employee id; blank means leave out. */
  people: Record<string, string>
  weekFound: boolean
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
const noon = (dateKey: string) => new Date(`${dateKey}T12:00:00`)

function Notice({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <p className={cn(
      'flex items-start gap-2 rounded-lg border px-3 py-2 text-sm',
      warn
        ? 'border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]'
        : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)]',
    )}>
      {warn ? <AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> : <Info size={15} className="mt-0.5 flex-shrink-0" />}
      <span>{children}</span>
    </p>
  )
}

export function ImportScheduleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shifts, importShifts } = useScheduleStore()
  const employees = useActiveEmployees()
  const blocks = useScheduleBlocksStore((s) => s.blocks)
  const exceptions = useScheduleExceptionsStore((s) => s.exceptions)
  const preferences = useEmployeeInsightsStore((s) => s.preferences)
  const loadInsights = useEmployeeInsightsStore((s) => s.loadInsights)

  const fileRef = useRef<HTMLInputElement>(null)
  // Raised by each new photo, so a slow answer for an earlier one is ignored.
  const attempt = useRef(0)
  const [photo, setPhoto] = useState('')
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [review, setReview] = useState<Review | null>(null)
  const [weekStart, setWeekStart] = useState(() => sheetWeekStart(new Date()))
  const [saved, setSaved] = useState('')

  useEffect(() => {
    if (open) loadInsights()
  }, [loadInsights, open])

  useEffect(() => () => { attempt.current += 1 }, [])

  const reset = () => {
    attempt.current += 1
    setPhoto(''); setReading(false); setError(''); setReview(null); setSaved('')
  }

  const close = () => {
    onClose()
    if (saved) reset()
  }

  const read = async (file?: File) => {
    if (!file) return
    reset()
    const current = attempt.current
    setReading(true)
    try {
      const image = await preparePhoto(file)
      if (current !== attempt.current) return
      setPhoto(image)
      const result = await readSchedulePhoto(currentStoreId(), image)
      if (current !== attempt.current) return
      const { rows, elsewhere } = rowsFromReading(result)
      if (!result.found || !rows.length) {
        setError(`No shifts for store ${currentStoreId()} were found in that photo. Try one that shows the whole sheet.`)
        return
      }
      const firstDay = result.columns[0]?.weekday ?? 'sun'
      const week = findSheetWeek(result.columns)
      setWeekStart(week ?? sheetWeekStart(new Date(), firstDay))
      setReview({
        storeLabel: result.storeLabel,
        firstDay,
        rows,
        elsewhere,
        people: Object.fromEntries(rows.map((row) => [row.person, matchEmployee(row.person, employees)])),
        weekFound: Boolean(week),
      })
    } catch (err) {
      if (current === attempt.current) setError(err instanceof Error ? err.message : 'The photo could not be read.')
    } finally {
      if (current === attempt.current) setReading(false)
    }
  }

  const plan = useMemo(
    () => review && planImport(review.rows, review.people, weekStart, shifts),
    [review, weekStart, shifts],
  )
  const dayOrder = useMemo(() => {
    const first = SHEET_DAYS.indexOf(review?.firstDay ?? 'sun')
    return SHEET_DAYS.map((_, index) => SHEET_DAYS[(first + index) % 7])
  }, [review?.firstDay])

  const updateRow = (id: string, patch: Partial<ImportRow>) => setReview((state) => state && ({
    ...state, rows: state.rows.map((row) => row.id === id ? { ...row, ...patch } : row),
  }))

  const save = async () => {
    if (!plan || saving) return
    setSaving(true)
    setError('')
    try {
      await importShifts(plan.add.map(({ row, employeeId, date }) => {
        const { type, note } = shiftName(row, blocks)
        return { employeeId, date, startTime: row.start, endTime: row.end, type, note: note || undefined }
      }), plan.removeIds)
      setSaved(`${plan.add.length ? `${plural(plan.add.length, 'shift')} saved` : 'Schedule updated'} for ${format(weekStart, 'MMM d')} – ${format(addDays(weekStart, 6), 'MMM d, yyyy')}.`)
      setReview(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The shifts could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const warnings = ({ row, employeeId, date, valid, already, replaces }: PlannedRow) => {
    if (!row.include || !employeeId) return []
    const list: string[] = []
    if (row.check) list.push(`Check against the photo: ${row.check}`)
    if (!valid) list.push('These hours do not work. Fix them or untick the shift.')
    if (replaces.length) list.push(`Replaces ${replaces.map((shift) => formatShiftTime(shift.startTime, shift.endTime)).join(' and ')} already in the schedule.`)
    if (already) return list
    const absence = exceptions.find((item) => item.employeeId === employeeId && item.date === date && (item.type === 'pto' || item.type === 'sick'))
    if (absence) list.push(absence.type === 'sick' ? 'Marked sick that day.' : 'Has time off that day.')
    if (preferences.find((item) => item.employeeId === employeeId)?.unavailableDays.includes(noon(date).getDay())) {
      list.push('Marked unavailable on this weekday.')
    }
    return list
  }

  const names = review ? [...new Set(review.rows.map((row) => row.person))] : []
  const unmatched = review ? names.filter((name) => !review.people[name]) : []

  return (
    <Modal open={open} onClose={close} title="Import from photo" subtitle={`Store ${currentStoreId()}`} size={review ? 'xl' : 'md'}>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Schedule photo"
        onChange={(event) => {
          read(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      <div className="space-y-4">
        {error && (
          <p role="alert" className="rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-sm text-[var(--status-danger-text)]">{error}</p>
        )}

        {saved ? (
          <div className="py-6 text-center" role="status">
            <CalendarCheck size={28} className="mx-auto text-[var(--accent)]" />
            <p className="mt-3 font-semibold text-[var(--text)]">{saved}</p>
            <div className="mt-5 flex justify-center gap-2">
              <Button variant="ghost" onClick={reset}>Import another</Button>
              <Button variant="primary" onClick={close}>Done</Button>
            </div>
          </div>
        ) : reading ? (
          <div className="py-4 text-center" role="status">
            {photo && <img src={photo} alt="Schedule being read" className="mx-auto max-h-56 rounded-lg border border-[var(--border)]" />}
            <p className="mt-4 font-semibold text-[var(--text)]">Reading the schedule…</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">This can take up to a minute.</p>
            <Button className="mt-4" variant="ghost" onClick={reset}>Cancel</Button>
          </div>
        ) : review && plan ? (
          <>
            <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <Input
                label="Week starting"
                type="date"
                value={format(weekStart, 'yyyy-MM-dd')}
                onChange={(event) => { if (event.target.value) setWeekStart(sheetWeekStart(noon(event.target.value), review.firstDay)) }}
                helperText={`${format(weekStart, 'EEE, MMM d')} – ${format(addDays(weekStart, 6), 'EEE, MMM d, yyyy')}`}
              />
              <Button variant="ghost" icon={<ImageUp size={14} />} onClick={() => fileRef.current?.click()}>Use another photo</Button>
            </div>

            <details className="rounded-lg border border-[var(--border)] sm:open:pb-1" open>
              <summary className="cursor-pointer px-3 py-2.5 text-sm font-medium text-[var(--text)]">Photo</summary>
              <div className="max-h-72 overflow-auto px-3 pb-3">
                <img src={photo} alt="Schedule sheet" className="w-[860px] max-w-none rounded sm:w-full" />
              </div>
            </details>

            {!review.weekFound && <Notice warn>The dates on the sheet could not be matched to a week. Check the week above.</Notice>}
            {review.storeLabel && !review.storeLabel.toUpperCase().includes(currentStoreId().toUpperCase()) && (
              <Notice warn>The sheet says “{review.storeLabel}”, not store {currentStoreId()}. Make sure this is the right photo.</Notice>
            )}
            {unmatched.length > 0 && (
              <Notice warn>{unmatched.join(', ')} {unmatched.length === 1 ? 'is' : 'are'} not matched to an employee and will be left out unless you choose one.</Notice>
            )}
            {review.elsewhere.length > 0 && (
              <Notice>
                Left out, working at another store: {[...new Set(review.elsewhere.map((item) => item.person))].map((person) => {
                  const own = review.elsewhere.filter((item) => item.person === person)
                  return `${person} (${plural(own.length, 'shift')}, ${[...new Set(own.map((item) => item.store))].join(', ')})`
                }).join('; ')}
              </Notice>
            )}
            {plan.untouched > 0 && <Notice>{plural(plan.untouched, 'saved shift')} that week {plan.untouched === 1 ? 'is' : 'are'} not covered by this import and will stay as {plan.untouched === 1 ? 'it is' : 'they are'}.</Notice>}

            <div className="space-y-3">
              {names.map((name) => (
                <section key={name} aria-label={name} className="rounded-xl border border-[var(--border)]">
                  <div className="grid gap-2 border-b border-[var(--border)] px-3 py-3 sm:grid-cols-[1fr_16rem] sm:items-center">
                    <p className="min-w-0 text-sm text-[var(--text-secondary)]">On the sheet: <span className="font-semibold text-[var(--text)]">{name}</span></p>
                    <Select
                      aria-label={`Employee for ${name}`}
                      value={review.people[name]}
                      onChange={(event) => setReview({ ...review, people: { ...review.people, [name]: event.target.value } })}
                    >
                      <option value="">Leave out</option>
                      {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
                    </Select>
                  </div>
                  {review.people[name] && (
                    <ul className="divide-y divide-[var(--border)]">
                      {plan.planned.filter((item) => item.row.person === name).map((item) => {
                        const { row, already } = item
                        const notes = warnings(item)
                        const day = format(noon(sheetDateKey(weekStart, row.weekday)), 'EEE, MMM d')
                        return (
                          <li key={row.id} className={cn('px-3 py-2.5', !row.include && 'opacity-60')}>
                            <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 sm:grid-cols-[auto_10rem_8.5rem_8.5rem_1fr]">
                              <input
                                type="checkbox"
                                className="h-5 w-5 accent-[var(--accent)]"
                                checked={row.include}
                                aria-label={`Include ${name}, ${day}`}
                                onChange={(event) => updateRow(row.id, { include: event.target.checked })}
                              />
                              <div className="col-span-2 sm:col-span-1">
                                <Select aria-label={`Day for ${name}, ${day}`} value={row.weekday} onChange={(event) => updateRow(row.id, { weekday: event.target.value as SheetDay })}>
                                  {dayOrder.map((weekday) => (
                                    <option key={weekday} value={weekday}>{format(noon(sheetDateKey(weekStart, weekday)), 'EEE, MMM d')}</option>
                                  ))}
                                </Select>
                              </div>
                              <div className="col-start-2 sm:col-start-auto">
                                <Input type="time" aria-label={`Start for ${name}, ${day}`} value={row.start} onChange={(event) => updateRow(row.id, { start: event.target.value })} />
                              </div>
                              <Input type="time" aria-label={`End for ${name}, ${day}`} value={row.end} onChange={(event) => updateRow(row.id, { end: event.target.value })} />
                              <p className="col-span-2 col-start-2 truncate text-xs text-[var(--text-secondary)] sm:col-span-1 sm:col-start-auto sm:text-right">
                                {already ? 'Already in the schedule' : [shiftName(row, blocks).type, shiftName(row, blocks).note].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                            {notes.length > 0 && (
                              <ul className="mt-2 space-y-0.5 pl-7 text-xs font-medium text-[var(--status-warn-text)]">
                                {notes.map((note) => <li key={note}>{note}</li>)}
                              </ul>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            <div className="sticky -bottom-4 -mx-4 flex items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:-bottom-5 sm:-mx-5 sm:px-5">
              <p className="text-xs text-[var(--text-secondary)]" aria-live="polite">
                {plan.invalid > 0
                  ? `Fix the hours on ${plural(plan.invalid, 'shift')} first.`
                  : `${plural(plan.add.length, 'new shift')}${plan.removeIds.length ? `, ${plan.removeIds.length} replaced` : ''}`}
              </p>
              <Button variant="primary" loading={saving} disabled={plan.invalid > 0 || (!plan.add.length && !plan.removeIds.length)} onClick={save}>
                {plan.add.length ? `Save ${plural(plan.add.length, 'shift')}` : 'Save changes'}
              </Button>
            </div>
          </>
        ) : (
          <div className="py-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-light)] text-[var(--accent)]"><ImageUp size={22} /></div>
            <p className="mt-4 font-semibold text-[var(--text)]">Take or choose a photo of the printed schedule</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--text-secondary)]">Get the whole sheet in frame, day headings included. You check every shift before anything is saved.</p>
            <Button className="mt-5" variant="primary" icon={<ImageUp size={15} />} onClick={() => fileRef.current?.click()}>Choose photo</Button>
            <p className="mt-4 text-xs text-[var(--text-tertiary)]">The photo is sent to Anthropic’s Claude to be read. LunaDash does not keep it; Anthropic may for up to 30 days.</p>
          </div>
        )}
      </div>
    </Modal>
  )
}
