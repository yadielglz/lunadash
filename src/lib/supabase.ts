import { createClient } from '@supabase/supabase-js'
import type { Employee, Shift } from '../store/scheduleStore'
import type { ScheduleBlock } from '../store/scheduleBlocksStore'
import type { ScheduleTemplate, TemplateShift } from '../store/scheduleTemplatesStore'
import type { EmployeeSale, EmployeeSchedulePreference } from '../store/employeeInsightsStore'
import type { Goal } from '../store/goalsStore'
import type { Announcement } from '../store/displayStore'
import type { Task, TaskCategory } from '../store/tasksStore'
import type { ScheduleException } from '../store/scheduleExceptionsStore'
import type { CommissionSnapshot } from '../store/commissionSnapshotStore'
import { normalizeNRTrackingEntry, type NRTrackingEntry } from './nrTracking'
import { useSyncStore } from '../store/syncStore'
import type { AccessRole } from '../store/uiStore'
import { setDealerOverride, setDealerOverrides } from './dealers'
import { normalizeAccessCode, normalizeStoreId } from './storeIds'
import { isInstalledPwa } from './pwa'
import { normalizeStoreHours, type StoreHours } from './storeHours'

export const supabase = createClient(
  'https://vzbuboclkpdthztfprgg.supabase.co',
  'sb_publishable_NzT-BI3Yy3ahV_WNx4X-_A_bhVz4l1X',
  {
    auth: {
      // The installed app stays signed in. In a browser each tab has its own
      // sign-in, so two tabs can use different logins.
      storage: typeof window === 'undefined' ? undefined : isInstalledPwa() ? window.localStorage : window.sessionStorage,
      detectSessionInUrl: false,
    },
  },
)

export const GLOBAL_ANNOUNCEMENT_STORE_ID = 'ALL'

/** Calls an Edge Function and surfaces the message it returned. */
export async function invokeFunction<T>(name: string, body: object, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    const response = (error as { context?: unknown }).context
    const details = response instanceof Response ? await response.clone().json().catch(() => null) as { error?: string } | null : null
    throw new Error(details?.error || error.message || fallback)
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}

// ── Types ─────────────────────────────────────────────────────────────────────

type DbGoal = {
  id: string; store_id: string; title: string; description: string; category: string
  target: number; current_val: number; unit: string; deadline: string
  color: string; daily_target: number; daily_log: Record<string, number>
  milestones: Goal['milestones']; created_at: string
}

export type EodSnapshotFunctionResult = {
  message: string
  updated?: number
  forced?: boolean
  skipped?: boolean
}

type DbSettings = {
  store_id: string; company_name: string; store_number: string; slide_interval: number
  dealer_nickname?: string | null; dealer_location?: string | null
  store_hours?: StoreHours | null
}

export type StoreSummary = DbSettings

type DbEmployee = {
  id: string; store_id: string; name: string; role: string; color: string; sort_order?: number | null; active?: boolean; created_at: string
}

type DbShift = {
  id: string; store_id: string; employee_id: string; date: string
  start_time: string; end_time: string; type: Shift['type']; note: string | null
  created_at: string
}

type DbScheduleException = {
  id: string; store_id: string; employee_id: string | null; exception_date: string
  type: ScheduleException['type']; start_time: string | null; end_time: string | null
  note: string | null; created_at: string
}

type DbScheduleBlock = {
  id: string; store_id: string; name: string; start_time: string; end_time: string
  note: string | null; color: string; sort_order: number | null; counts_toward_coverage?: boolean | null; created_at: string
}

type DbScheduleTemplate = {
  id: string; store_id: string; name: string; shifts: TemplateShift[]; created_at: string
}

type DbEmployeeSchedulePreference = {
  employee_id: string; store_id: string; preferred_days: number[] | null
  unavailable_days: number[] | null; preferred_blocks: string[] | null
  max_hours_per_week: number | null; notes: string | null; updated_at: string
}

type DbEmployeeSale = {
  id: string; store_id: string; employee_id: string | null; sale_date: string
  category: EmployeeSale['category']; gross_revenue: number | null
  accessory_revenue: number | null; protection_count: number | null
  estimated_net_revenue: number | null; note: string | null; created_at: string
}

type DbNRTrackingEntry = {
  id: string; sale_id: string; created_at: string; sale_date: string
  employee_id: string | null; employee_name: string | null
  store_id: string | null; store_name: string | null
  source: NRTrackingEntry['source']; category: NRTrackingEntry['category']
  plan_id: string; plan_name: string; line_count: number
  mrc: number; nr: number; notes: string | null
  sale_type: NRTrackingEntry['saleType']; account_line_count_before: number
  account_line_count_after: number; account_mrc_before: number; account_mrc_after: number
  accessory_revenue: number; dashboard_pushed_at: string | null; dashboard_pushed_by: string | null
  source_pushed_at: string | null; source_pushed_by: string | null
  product_category: NRTrackingEntry['productCategory']
}

type DbAnnouncement = {
  id: string; store_id: string; text: string; priority: Announcement['priority']; start_at?: string | null; end_at?: string | null; created_at: string
}

type DbShiftPatch = Partial<{
  employee_id: string
  date: string
  start_time: string
  end_time: string
  type: Shift['type']
  note: string
}>

type DbScheduleBlockPatch = Partial<{
  store_id: string
  name: string
  start_time: string
  end_time: string
  note: string
  color: string
  sort_order: number
  counts_toward_coverage: boolean
}>

type DbGoalPatch = Partial<{
  title: string
  description: string
  category: string
  target: number
  current_val: number
  unit: string
  deadline: string
  color: string
  daily_target: number
  daily_log: Goal['dailyLog']
  milestones: Goal['milestones']
}>

type DbTaskPatch = Partial<{
  title: string
  category: Task['category']
  sort_order: number
  completed_date: string | null
}>

type DbCommissionSnapshot = {
  id: string
  store_id: string
  snapshot_date: string
  employee_name: string
  commission: number
  commission_opportunity: number
  accessories: number
  accessory_goal: number
  revenue: number
  revenue_goal: number
  vaf: number
  vaf_goal: number
  voice_lines: number
  voice_lines_goal: number
  bts: number
  bts_goal: number
  notes: string | null
  sort_order: number | null
  updated_by: string | null
  updated_at: string
  created_at: string
}

type DbCommissionSnapshotPatch = Partial<{
  store_id: string
  snapshot_date: string
  employee_name: string
  commission: number
  commission_opportunity: number
  accessories: number
  accessory_goal: number
  revenue: number
  revenue_goal: number
  vaf: number
  vaf_goal: number
  voice_lines: number
  voice_lines_goal: number
  bts: number
  bts_goal: number
  notes: string
  sort_order: number
  updated_by: string
  updated_at: string
}>

type DbAnnouncementPatch = Partial<{
  text: string
  priority: Announcement['priority']
  start_at: string | null
  end_at: string | null
}>

type DbScheduleExceptionPatch = Partial<{
  employee_id: string | null
  exception_date: string
  type: ScheduleException['type']
  start_time: string | null
  end_time: string | null
  note: string
}>

function isMissingStoreHoursColumnError(error: unknown) {
  if (!isSupabaseError(error)) return false
  const text = `${error.code ?? ''} ${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`.toLowerCase()
  return text.includes('store_hours')
    || text.includes('column app_settings.store_hours does not exist')
    || text.includes("could not find the 'store_hours'")
}

function isMissingKioskCommandColumnError(error: unknown) {
  if (!isSupabaseError(error)) return false
  const text = `${error.code ?? ''} ${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`.toLowerCase()
  return text.includes('kiosk_enrollments')
    && (text.includes("'command'")
      || text.includes('command_issued_at')
      || text.includes('command_ack_at')
      || text.includes('schema cache'))
}

function isMissingCoverageColumnError(error: unknown) {
  if (!isSupabaseError(error)) return false
  const text = `${error.code ?? ''} ${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`.toLowerCase()
  return text.includes('counts_toward_coverage')
    || text.includes("could not find the 'counts_toward_coverage'")
}

export type StoreAccessCode = {
  id: string
  dealer_code: string
  store_id: string
  assigned_store_ids?: string[]
  role: AccessRole
  label: string | null
  is_active: boolean
  created_at: string
  last_used_at: string | null
  onboarded_at: string | null
}

type SupabaseError = {
  code?: string
  message?: string
  details?: string
  hint?: string
}

function isSupabaseError(error: unknown): error is SupabaseError {
  return typeof error === 'object' && error !== null
}

function isMissingTableError(error: unknown) {
  if (!isSupabaseError(error)) return false
  const text = `${error.code ?? ''} ${error.message ?? ''} ${error.details ?? ''}`.toLowerCase()
  return text.includes('42p01')
    || text.includes('pgrst205')
    || text.includes('could not find the table')
    || text.includes('relation "public.tasks" does not exist')
}

function isMissingEmployeeSortColumnError(error: unknown) {
  if (!isSupabaseError(error)) return false
  const text = `${error.code ?? ''} ${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`.toLowerCase()
  return text.includes('sort_order')
    || text.includes('column employees.sort_order does not exist')
    || text.includes('could not find the')
}

function isMissingAnnouncementPeriodColumnError(error: unknown) {
  if (!isSupabaseError(error)) return false
  const text = `${error.code ?? ''} ${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`.toLowerCase()
  return text.includes('start_at')
    || text.includes('end_at')
    || text.includes('announcement period')
    || text.includes('could not find the')
}

function throwIfError(error: unknown, context: string) {
  if (!error) return
  const message = isSupabaseError(error)
    ? error.message ?? error.details ?? String(error)
    : error instanceof Error ? error.message : String(error)
  throw new Error(`${context}: ${message}`)
}

let optionalTasksWarningShown = false
let optionalScheduleBlocksWarningShown = false
let optionalScheduleTemplatesWarningShown = false
let optionalScheduleExceptionsWarningShown = false
let optionalEmployeeInsightsWarningShown = false
let optionalCommissionSnapshotsWarningShown = false

function logOptionalTasksWarning(action: string, error: unknown) {
  if (!isMissingTableError(error)) return false
  if (!optionalTasksWarningShown) {
    optionalTasksWarningShown = true
    console.warn(`Tasks table is not available in this Supabase Database Sync project; ${action} will stay local until schema.sql is applied.`)
  }
  return true
}

function logOptionalScheduleBlocksWarning(action: string, error: unknown) {
  if (!isMissingTableError(error)) return false
  if (!optionalScheduleBlocksWarningShown) {
    optionalScheduleBlocksWarningShown = true
    console.warn(`Schedule blocks table is not available in this Supabase Database Sync project; ${action} will stay local until schema.sql is applied.`)
  }
  return true
}

function logOptionalScheduleTemplatesWarning(action: string, error: unknown) {
  if (!isMissingTableError(error)) return false
  if (!optionalScheduleTemplatesWarningShown) {
    optionalScheduleTemplatesWarningShown = true
    console.warn(`Schedule templates table is not available in this Supabase Database Sync project; ${action} will stay local until schema.sql is applied.`)
  }
  return true
}

function logOptionalEmployeeInsightsWarning(action: string, error: unknown) {
  if (!isMissingTableError(error)) return false
  if (!optionalEmployeeInsightsWarningShown) {
    optionalEmployeeInsightsWarningShown = true
    console.warn(`Employee insights tables are not available in this Supabase Database Sync project; ${action} will stay local until schema.sql is applied.`)
  }
  return true
}

function logOptionalCommissionSnapshotsWarning(action: string, error: unknown) {
  if (!isMissingTableError(error)) return false
  if (!optionalCommissionSnapshotsWarningShown) {
    optionalCommissionSnapshotsWarningShown = true
    console.warn(`Commission snapshots table is not available in this Supabase Database Sync project; ${action} will stay local until schema.sql is applied.`)
  }
  return true
}

// ── Access ───────────────────────────────────────────────────────────────────

export type SignInResult =
  | { status: 'ok'; access: StoreAccessCode }
  | { status: 'invalid' }
  | { status: 'locked'; retry_minutes: number }

export type ServerSession = {
  access_id: string | null
  role: AccessRole
  all_stores: boolean
  store_ids: string[]
}

function normalizeAccessRow(row: StoreAccessCode): StoreAccessCode {
  return {
    ...row,
    dealer_code: normalizeAccessCode(row.dealer_code),
    store_id: normalizeStoreId(row.store_id),
    assigned_store_ids: (row.assigned_store_ids?.length ? row.assigned_store_ids : [row.store_id]).map(normalizeStoreId),
  }
}

/** Gives this browser an identity. It can see nothing until a PIN or an approved display is attached to it. */
async function ensureDevice() {
  const { data } = await supabase.auth.getSession()
  if (data.session) return
  const { error } = await supabase.auth.signInAnonymously()
  if (error) {
    throw new Error(error.status === 429
      ? 'Too many new sign-ins from this network. Try again in a few minutes.'
      : `Could not reach sign-in: ${error.message}`)
  }
}

export async function dbSignIn(login: string, pin: string): Promise<SignInResult> {
  await ensureDevice()
  const { data, error } = await supabase.rpc('luna_sign_in', { p_login: normalizeAccessCode(login), p_pin: pin })
  throwIfError(error, 'Could not sign in')
  const result = data as SignInResult
  return result.status === 'ok' ? { ...result, access: normalizeAccessRow(result.access) } : result
}

export async function dbSignOut() {
  const { data } = await supabase.auth.getSession()
  if (!data.session) return
  const { error } = await supabase.rpc('luna_sign_out')
  throwIfError(error, 'Could not sign out')
}

/** What the server says this browser may do, or null when it is signed out. */
export async function dbGetSession(): Promise<ServerSession | null> {
  const { data: auth } = await supabase.auth.getSession()
  if (!auth.session) return null
  const { data, error } = await supabase.rpc('luna_session')
  throwIfError(error, 'Could not check your sign-in')
  return data as ServerSession | null
}

export async function dbConfirmPin(pin: string): Promise<{ status: 'ok' | 'invalid' | 'locked' | 'signed_out'; retry_minutes?: number }> {
  const { data, error } = await supabase.rpc('luna_confirm_pin', { p_pin: pin })
  throwIfError(error, 'Could not check your PIN')
  return data
}

export async function dbGetAccessCodes(): Promise<StoreAccessCode[]> {
  const { data, error } = await supabase.rpc('luna_access_list')
  throwIfError(error, 'Could not load logins')
  return ((data ?? []) as StoreAccessCode[]).map(normalizeAccessRow)
}

export type AccessCodePatch = Partial<Pick<StoreAccessCode, 'dealer_code' | 'label' | 'role' | 'store_id' | 'is_active' | 'assigned_store_ids'>> & {
  pin?: string
  reset_onboarding?: boolean
}

/** Pass null to add a login. The server decides what the signed-in person may change. */
export async function dbSaveAccessCode(id: string | null, patch: AccessCodePatch) {
  const { error } = await supabase.rpc('luna_access_save', {
    p_id: id,
    p_patch: {
      ...patch,
      ...(patch.dealer_code !== undefined ? { dealer_code: normalizeAccessCode(patch.dealer_code) } : {}),
      ...(patch.store_id !== undefined ? { store_id: normalizeStoreId(patch.store_id) } : {}),
      ...(patch.assigned_store_ids ? { assigned_store_ids: patch.assigned_store_ids.map(normalizeStoreId).filter(Boolean) } : {}),
    },
  })
  throwIfError(error, 'Could not save login')
}

export async function dbDeleteAccessCode(id: string) {
  const { error } = await supabase.rpc('luna_access_delete', { p_id: id })
  throwIfError(error, 'Could not delete login')
}

export async function dbMarkAccessOnboarded() {
  const { error } = await supabase.rpc('luna_complete_onboarding')
  throwIfError(error, 'Could not complete onboarding')
}

export async function dbCheckSchemaHealth() {
  const tables = ['employees', 'employee_schedule_preferences', 'employee_sales', 'shifts', 'schedule_exceptions', 'schedule_blocks', 'schedule_templates', 'goals', 'announcements', 'app_settings', 'tasks', 'commission_snapshots']
  const results = await Promise.all(tables.map(async (table) => {
    const { error } = await supabase.from(table).select('*', { head: true, count: 'exact' })
    return {
      table,
      ok: !error,
      message: error ? (isSupabaseError(error) ? error.message ?? error.details ?? 'Unavailable' : 'Unavailable') : 'Ready',
    }
  }))
  return results
}

// ── Employees ─────────────────────────────────────────────────────────────────

export async function dbGetEmployees(storeId: string): Promise<Employee[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('employees')
    .select('*')
    .eq('store_id', sid)
    .order('created_at')
  throwIfError(error, 'Could not load employees')
  return (data ?? []).map(dbToEmployee).sort(compareEmployees)
}

function dbToEmployee(r: DbEmployee): Employee {
  return { id: r.id, storeId: r.store_id, name: r.name, role: r.role, color: r.color, sortOrder: r.sort_order ?? undefined, active: r.active ?? true }
}

function compareEmployees(a: Employee, b: Employee) {
  const aOrder = a.sortOrder ?? Number.MAX_SAFE_INTEGER
  const bOrder = b.sortOrder ?? Number.MAX_SAFE_INTEGER
  if (aOrder !== bOrder) return aOrder - bOrder
  return a.name.localeCompare(b.name)
}

function employeePatchToDb(patch: Partial<Employee>) {
  const dbPatch: Record<string, string | number | boolean | undefined> = {}
  if (patch.name !== undefined) dbPatch.name = patch.name
  if (patch.role !== undefined) dbPatch.role = patch.role
  if (patch.color !== undefined) dbPatch.color = patch.color
  if (patch.storeId !== undefined) dbPatch.store_id = normalizeStoreId(patch.storeId)
  if (patch.sortOrder !== undefined) dbPatch.sort_order = patch.sortOrder
  if (patch.active !== undefined) dbPatch.active = patch.active
  return dbPatch
}

export async function dbInsertEmployee(e: Employee, storeId: string) {
  const sid = normalizeStoreId(storeId)
  const { error } = await supabase.from('employees').insert({
    id: e.id, store_id: sid, name: e.name, role: e.role, color: e.color, sort_order: e.sortOrder ?? 0,
  })
  if (error && isMissingEmployeeSortColumnError(error)) {
    const legacy = await supabase.from('employees').insert({
      id: e.id, store_id: sid, name: e.name, role: e.role, color: e.color,
    })
    throwIfError(legacy.error, 'Could not save employee')
    return
  }
  throwIfError(error, 'Could not save employee')
}

export async function dbUpdateEmployee(id: string, patch: Partial<Employee>) {
  const dbPatch = employeePatchToDb(patch)
  if (Object.keys(dbPatch).length === 0) return
  const { error } = await supabase.from('employees').update(dbPatch).eq('id', id)
  if (error && isMissingEmployeeSortColumnError(error)) {
    const legacyPatch = { ...dbPatch }
    delete legacyPatch.sort_order
    if (Object.keys(legacyPatch).length === 0) return
    const legacy = await supabase.from('employees').update(legacyPatch).eq('id', id)
    throwIfError(legacy.error, 'Could not update employee')
    return
  }
  throwIfError(error, 'Could not update employee')
}

export async function dbDeleteEmployee(id: string) {
  const { error } = await supabase.from('employees').delete().eq('id', id)
  throwIfError(error, 'Could not delete employee')
}

// ── Shifts ────────────────────────────────────────────────────────────────────

export async function dbGetShifts(storeId: string): Promise<Shift[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('shifts').select('*').eq('store_id', sid).order('date')
  throwIfError(error, 'Could not load shifts')
  return ((data ?? []) as DbShift[]).map((r) => ({
    id: r.id, storeId: r.store_id, employeeId: r.employee_id, date: r.date,
    startTime: r.start_time, endTime: r.end_time, type: r.type, note: r.note ?? '',
  }))
}

export async function dbInsertShift(s: Shift, storeId: string) {
  const sid = normalizeStoreId(storeId)
  const { error } = await supabase.from('shifts').insert({
    id: s.id, store_id: sid, employee_id: s.employeeId, date: s.date,
    start_time: s.startTime, end_time: s.endTime, type: s.type, note: s.note ?? '',
  })
  throwIfError(error, 'Could not save shift')
}

/** Saves a set of shifts together: all of them or none. */
export async function dbInsertShifts(shifts: Shift[], storeId: string) {
  const sid = normalizeStoreId(storeId)
  const { error } = await supabase.from('shifts').insert(shifts.map((s) => ({
    id: s.id, store_id: sid, employee_id: s.employeeId, date: s.date,
    start_time: s.startTime, end_time: s.endTime, type: s.type, note: s.note ?? '',
  })))
  throwIfError(error, 'Could not save the shifts')
}

export async function dbDeleteShifts(ids: string[], storeId: string) {
  const { error } = await supabase.from('shifts').delete().eq('store_id', normalizeStoreId(storeId)).in('id', ids)
  throwIfError(error, 'The new shifts are saved, but the ones they replace could not be removed. Try again')
}

export async function dbUpdateShift(id: string, s: Partial<Shift>) {
  const patch: DbShiftPatch = {}
  if (s.employeeId !== undefined) patch.employee_id = s.employeeId
  if (s.date       !== undefined) patch.date        = s.date
  if (s.startTime  !== undefined) patch.start_time  = s.startTime
  if (s.endTime    !== undefined) patch.end_time    = s.endTime
  if (s.type       !== undefined) patch.type        = s.type
  if (s.note       !== undefined) patch.note        = s.note
  const { error } = await supabase.from('shifts').update(patch).eq('id', id)
  throwIfError(error, 'Could not update shift')
}

export async function dbDeleteShift(id: string) {
  const { error } = await supabase.from('shifts').delete().eq('id', id)
  throwIfError(error, 'Could not delete shift')
}

// ── Schedule blocks ──────────────────────────────────────────────────────────

function scheduleExceptionToDb(exception: ScheduleException, storeId: string) {
  return {
    id: exception.id,
    store_id: normalizeStoreId(exception.storeId ?? storeId),
    employee_id: exception.type === 'holiday' || exception.type === 'blackout' ? null : exception.employeeId ?? null,
    exception_date: exception.date,
    type: exception.type,
    start_time: exception.startTime || null,
    end_time: exception.endTime || null,
    note: exception.note ?? '',
  }
}

function dbToScheduleException(row: DbScheduleException): ScheduleException {
  return {
    id: row.id,
    storeId: row.store_id,
    employeeId: row.employee_id,
    date: row.exception_date,
    type: row.type,
    startTime: row.start_time,
    endTime: row.end_time,
    note: row.note ?? '',
    createdAt: row.created_at,
  }
}

export async function dbGetScheduleExceptions(storeId: string): Promise<ScheduleException[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('schedule_exceptions')
    .select('*')
    .eq('store_id', sid)
    .order('exception_date')
    .order('created_at')
  if (logOptionalScheduleExceptionsWarning('schedule exceptions', error)) return []
  throwIfError(error, 'Could not load schedule exceptions')
  return ((data ?? []) as DbScheduleException[]).map(dbToScheduleException)
}

export async function dbInsertScheduleException(exception: ScheduleException, storeId: string) {
  const { error } = await supabase.from('schedule_exceptions').insert(scheduleExceptionToDb(exception, storeId))
  if (!logOptionalScheduleExceptionsWarning('new schedule exceptions', error)) throwIfError(error, 'Could not save schedule exception')
}

export async function dbUpdateScheduleException(id: string, patch: Partial<ScheduleException>) {
  const dbPatch: DbScheduleExceptionPatch = {}
  if (patch.employeeId !== undefined) dbPatch.employee_id = patch.type === 'holiday' || patch.type === 'blackout' ? null : patch.employeeId ?? null
  if (patch.date !== undefined) dbPatch.exception_date = patch.date
  if (patch.type !== undefined) dbPatch.type = patch.type
  if (patch.startTime !== undefined) dbPatch.start_time = patch.startTime || null
  if (patch.endTime !== undefined) dbPatch.end_time = patch.endTime || null
  if (patch.note !== undefined) dbPatch.note = patch.note
  const { error } = await supabase.from('schedule_exceptions').update(dbPatch).eq('id', id)
  if (!logOptionalScheduleExceptionsWarning('schedule exception updates', error)) throwIfError(error, 'Could not update schedule exception')
}

export async function dbDeleteScheduleException(id: string) {
  const { error } = await supabase.from('schedule_exceptions').delete().eq('id', id)
  if (!logOptionalScheduleExceptionsWarning('schedule exception deletion', error)) throwIfError(error, 'Could not delete schedule exception')
}

function dbToScheduleBlock(r: DbScheduleBlock): ScheduleBlock {
  return {
    id: r.id,
    storeId: r.store_id,
    name: r.name,
    startTime: r.start_time,
    endTime: r.end_time,
    note: r.note ?? '',
    color: r.color,
    sortOrder: r.sort_order ?? 0,
    countsTowardCoverage: r.counts_toward_coverage ?? true,
  }
}

function scheduleBlockToDb(block: ScheduleBlock, storeId: string) {
  return {
    id: block.id,
    store_id: normalizeStoreId(block.storeId ?? storeId),
    name: block.name,
    start_time: block.startTime,
    end_time: block.endTime,
    note: block.note ?? '',
    color: block.color,
    sort_order: block.sortOrder,
    counts_toward_coverage: block.countsTowardCoverage ?? true,
  }
}

export async function dbGetScheduleBlocks(storeId: string): Promise<ScheduleBlock[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('schedule_blocks')
    .select('*')
    .eq('store_id', sid)
    .order('sort_order')
    .order('name')
  if (logOptionalScheduleBlocksWarning('schedule block data', error)) return []
  throwIfError(error, 'Could not load schedule blocks')
  return ((data ?? []) as DbScheduleBlock[]).map(dbToScheduleBlock)
}

export async function dbInsertScheduleBlock(block: ScheduleBlock, storeId: string) {
  const payload = scheduleBlockToDb(block, storeId)
  const { error } = await supabase.from('schedule_blocks').insert(payload)
  if (isMissingCoverageColumnError(error)) {
    const legacyPayload: Partial<typeof payload> = { ...payload }
    delete legacyPayload.counts_toward_coverage
    const retry = await supabase.from('schedule_blocks').insert(legacyPayload)
    if (!logOptionalScheduleBlocksWarning('new schedule blocks', retry.error)) throwIfError(retry.error, 'Could not save schedule block')
    return
  }
  if (!logOptionalScheduleBlocksWarning('new schedule blocks', error)) throwIfError(error, 'Could not save schedule block')
}

export async function dbUpdateScheduleBlock(id: string, patch: Partial<Omit<ScheduleBlock, 'id'>>) {
  const dbPatch: DbScheduleBlockPatch = {}
  if (patch.storeId !== undefined) dbPatch.store_id = normalizeStoreId(patch.storeId)
  if (patch.name !== undefined) dbPatch.name = patch.name
  if (patch.startTime !== undefined) dbPatch.start_time = patch.startTime
  if (patch.endTime !== undefined) dbPatch.end_time = patch.endTime
  if (patch.note !== undefined) dbPatch.note = patch.note
  if (patch.color !== undefined) dbPatch.color = patch.color
  if (patch.sortOrder !== undefined) dbPatch.sort_order = patch.sortOrder
  if (patch.countsTowardCoverage !== undefined) dbPatch.counts_toward_coverage = patch.countsTowardCoverage
  if (Object.keys(dbPatch).length === 0) return
  const { error } = await supabase.from('schedule_blocks').update(dbPatch).eq('id', id)
  if (isMissingCoverageColumnError(error)) {
    const legacyPatch: DbScheduleBlockPatch = { ...dbPatch }
    delete legacyPatch.counts_toward_coverage
    if (Object.keys(legacyPatch).length === 0) return
    const retry = await supabase.from('schedule_blocks').update(legacyPatch).eq('id', id)
    if (!logOptionalScheduleBlocksWarning('schedule block updates', retry.error)) throwIfError(retry.error, 'Could not update schedule block')
    return
  }
  if (!logOptionalScheduleBlocksWarning('schedule block updates', error)) throwIfError(error, 'Could not update schedule block')
}

export async function dbDeleteScheduleBlock(id: string) {
  const { error } = await supabase.from('schedule_blocks').delete().eq('id', id)
  if (!logOptionalScheduleBlocksWarning('schedule block deletion', error)) throwIfError(error, 'Could not delete schedule block')
}

// ── Schedule templates ───────────────────────────────────────────────────────

function dbToScheduleTemplate(r: DbScheduleTemplate): ScheduleTemplate {
  return {
    id: r.id,
    storeId: r.store_id,
    name: r.name,
    shifts: Array.isArray(r.shifts) ? r.shifts : [],
    createdAt: r.created_at,
  }
}

function scheduleTemplateToDb(template: ScheduleTemplate, storeId: string) {
  return {
    id: template.id,
    store_id: normalizeStoreId(template.storeId ?? storeId),
    name: template.name,
    shifts: template.shifts,
    created_at: template.createdAt,
  }
}

export async function dbGetScheduleTemplates(storeId: string): Promise<ScheduleTemplate[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('schedule_templates')
    .select('*')
    .eq('store_id', sid)
    .order('created_at', { ascending: false })
  if (logOptionalScheduleTemplatesWarning('schedule templates', error)) return []
  throwIfError(error, 'Could not load schedule templates')
  return ((data ?? []) as DbScheduleTemplate[]).map(dbToScheduleTemplate)
}

export async function dbInsertScheduleTemplate(template: ScheduleTemplate, storeId: string): Promise<boolean> {
  const { error } = await supabase.from('schedule_templates').upsert(scheduleTemplateToDb(template, storeId))
  if (logOptionalScheduleTemplatesWarning('new schedule templates', error)) return false
  throwIfError(error, 'Could not save schedule template')
  return true
}

export async function dbDeleteScheduleTemplate(id: string): Promise<boolean> {
  const { error } = await supabase.from('schedule_templates').delete().eq('id', id)
  if (logOptionalScheduleTemplatesWarning('schedule template deletion', error)) return false
  throwIfError(error, 'Could not delete schedule template')
  return true
}

// ── Employee insights ────────────────────────────────────────────────────────

function dbToEmployeeSchedulePreference(r: DbEmployeeSchedulePreference): EmployeeSchedulePreference {
  return {
    employeeId: r.employee_id ?? '',
    storeId: r.store_id,
    preferredDays: r.preferred_days ?? [],
    unavailableDays: r.unavailable_days ?? [],
    preferredBlocks: r.preferred_blocks ?? [],
    maxHoursPerWeek: r.max_hours_per_week,
    notes: r.notes ?? '',
    updatedAt: r.updated_at,
  }
}

function employeeSchedulePreferenceToDb(preference: EmployeeSchedulePreference, storeId: string) {
  return {
    employee_id: preference.employeeId,
    store_id: normalizeStoreId(preference.storeId ?? storeId),
    preferred_days: preference.preferredDays,
    unavailable_days: preference.unavailableDays,
    preferred_blocks: preference.preferredBlocks,
    max_hours_per_week: preference.maxHoursPerWeek,
    notes: preference.notes,
    updated_at: preference.updatedAt,
  }
}

function dbToEmployeeSale(r: DbEmployeeSale): EmployeeSale {
  return {
    id: r.id,
    storeId: r.store_id,
    employeeId: r.employee_id ?? '',
    saleDate: r.sale_date,
    category: r.category,
    grossRevenue: r.gross_revenue ?? 0,
    accessoryRevenue: r.accessory_revenue ?? 0,
    protectionCount: r.protection_count ?? 0,
    estimatedNetRevenue: r.estimated_net_revenue ?? 0,
    note: r.note ?? '',
    createdAt: r.created_at,
  }
}

function employeeSaleToDb(sale: EmployeeSale, storeId: string) {
  return {
    id: sale.id,
    store_id: normalizeStoreId(sale.storeId ?? storeId),
    employee_id: sale.employeeId,
    sale_date: sale.saleDate,
    category: sale.category,
    gross_revenue: sale.grossRevenue,
    accessory_revenue: sale.accessoryRevenue,
    protection_count: sale.protectionCount,
    estimated_net_revenue: sale.estimatedNetRevenue,
    note: sale.note,
    created_at: sale.createdAt,
  }
}

export async function dbGetEmployeeSchedulePreferences(storeId: string): Promise<EmployeeSchedulePreference[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('employee_schedule_preferences')
    .select('*')
    .eq('store_id', sid)
  if (logOptionalEmployeeInsightsWarning('employee schedule preferences', error)) return []
  throwIfError(error, 'Could not load employee schedule preferences')
  return ((data ?? []) as DbEmployeeSchedulePreference[]).map(dbToEmployeeSchedulePreference)
}

export async function dbUpsertEmployeeSchedulePreference(preference: EmployeeSchedulePreference, storeId: string): Promise<boolean> {
  const { error } = await supabase
    .from('employee_schedule_preferences')
    .upsert(employeeSchedulePreferenceToDb(preference, storeId))
  if (logOptionalEmployeeInsightsWarning('employee schedule preference updates', error)) return false
  throwIfError(error, 'Could not save employee schedule preference')
  return true
}

export async function dbGetEmployeeSales(storeId: string): Promise<EmployeeSale[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('employee_sales')
    .select('*')
    .eq('store_id', sid)
    .order('sale_date', { ascending: false })
    .order('created_at', { ascending: false })
  if (logOptionalEmployeeInsightsWarning('employee sales', error)) return []
  throwIfError(error, 'Could not load employee sales')
  return ((data ?? []) as DbEmployeeSale[]).map(dbToEmployeeSale)
}

export async function dbInsertEmployeeSale(sale: EmployeeSale, storeId: string): Promise<boolean> {
  const { error } = await supabase.from('employee_sales').insert(employeeSaleToDb(sale, storeId))
  if (logOptionalEmployeeInsightsWarning('employee sale entries', error)) return false
  throwIfError(error, 'Could not save employee sale')
  return true
}

export async function dbDeleteEmployeeSale(id: string): Promise<boolean> {
  const { error } = await supabase.from('employee_sales').delete().eq('id', id)
  if (logOptionalEmployeeInsightsWarning('employee sale deletion', error)) return false
  throwIfError(error, 'Could not delete employee sale')
  return true
}

// ── NR tracking ──────────────────────────────────────────────────────────────

function dbToNRTrackingEntry(row: DbNRTrackingEntry): NRTrackingEntry {
  return normalizeNRTrackingEntry({
    id: row.id,
    saleId: row.sale_id ?? row.id,
    createdAt: row.created_at,
    saleDate: row.sale_date,
    employeeId: row.employee_id ?? undefined,
    employeeName: row.employee_name ?? undefined,
    storeId: row.store_id ?? undefined,
    storeName: row.store_name ?? undefined,
    source: row.source,
    category: row.category,
    planId: row.plan_id,
    planName: row.plan_name,
    lineCount: row.line_count,
    mrc: Number(row.mrc),
    nr: Number(row.nr),
    notes: row.notes ?? undefined,
    saleType: row.sale_type ?? 'new-account',
    accountLineCountBefore: row.account_line_count_before ?? 0,
    accountLineCountAfter: row.account_line_count_after ?? row.line_count,
    accountMrcBefore: Number(row.account_mrc_before ?? 0),
    accountMrcAfter: Number(row.account_mrc_after ?? row.mrc),
    accessoryRevenue: Number(row.accessory_revenue ?? 0),
    dashboardPushedAt: row.dashboard_pushed_at ?? undefined,
    dashboardPushedBy: row.dashboard_pushed_by ?? undefined,
    sourcePushedAt: row.source_pushed_at ?? undefined,
    sourcePushedBy: row.source_pushed_by ?? undefined,
    productCategory: row.product_category ?? 'voice',
  })
}

function nrTrackingEntryToDb(entry: NRTrackingEntry, storeId: string) {
  const safe = normalizeNRTrackingEntry(entry)
  return {
    id: safe.id,
    sale_id: safe.saleId || safe.id,
    created_at: safe.createdAt,
    sale_date: safe.saleDate,
    employee_id: safe.employeeId || null,
    employee_name: safe.employeeName || null,
    store_id: normalizeStoreId(safe.storeId || storeId),
    store_name: safe.storeName || null,
    source: safe.source,
    category: safe.category,
    plan_id: safe.planId,
    plan_name: safe.planName,
    line_count: safe.lineCount,
    mrc: safe.mrc,
    // The database trigger independently derives NR from MRC.
    nr: safe.nr,
    notes: safe.notes || null,
    sale_type: safe.saleType,
    account_line_count_before: safe.accountLineCountBefore,
    account_line_count_after: safe.accountLineCountAfter,
    account_mrc_before: safe.accountMrcBefore,
    account_mrc_after: safe.accountMrcAfter,
    accessory_revenue: safe.accessoryRevenue,
    dashboard_pushed_at: safe.dashboardPushedAt || null,
    dashboard_pushed_by: safe.dashboardPushedBy || null,
    source_pushed_at: safe.sourcePushedAt || null,
    source_pushed_by: safe.sourcePushedBy || null,
    product_category: safe.productCategory,
  }
}

export async function dbGetNRTrackingEntries(storeId: string): Promise<NRTrackingEntry[]> {
  const { data, error } = await supabase
    .from('nr_tracking_entries')
    .select('*')
    .eq('store_id', normalizeStoreId(storeId))
    .order('sale_date', { ascending: false })
    .order('created_at', { ascending: false })
  throwIfError(error, 'Could not load NR tracking')
  return ((data ?? []) as DbNRTrackingEntry[]).map(dbToNRTrackingEntry)
}

export async function dbInsertNRTrackingEntry(entry: NRTrackingEntry, storeId: string): Promise<NRTrackingEntry> {
  const { data, error } = await supabase
    .from('nr_tracking_entries')
    .insert(nrTrackingEntryToDb(entry, storeId))
    .select('*')
    .single()
  throwIfError(error, 'Could not save NR entry')
  return dbToNRTrackingEntry(data as DbNRTrackingEntry)
}

export async function dbUpdateNRTrackingEntry(entry: NRTrackingEntry, storeId: string): Promise<NRTrackingEntry> {
  const payload = nrTrackingEntryToDb(entry, storeId)
  const patch: Partial<typeof payload> = { ...payload }
  delete patch.id
  delete patch.created_at
  const { data, error } = await supabase
    .from('nr_tracking_entries')
    .update(patch)
    .eq('id', payload.id)
    .select('*')
    .single()
  throwIfError(error, 'Could not update NR entry')
  return dbToNRTrackingEntry(data as DbNRTrackingEntry)
}

export async function dbDeleteNRTrackingEntry(id: string) {
  const { error } = await supabase.from('nr_tracking_entries').delete().eq('id', id)
  throwIfError(error, 'Could not delete NR entry')
}

export async function dbGetDashboardNRTrackingEntries(): Promise<NRTrackingEntry[]> {
  const { data, error } = await supabase
    .from('nr_tracking_entries')
    .select('*')
    .not('dashboard_pushed_at', 'is', null)
    .is('source_pushed_at', null)
  throwIfError(error, 'Could not load dashboard sales entries')
  return ((data ?? []) as DbNRTrackingEntry[]).map(dbToNRTrackingEntry)
}

export async function dbMarkNRTrackingDashboardPushed(id: string, pushedBy: string): Promise<NRTrackingEntry> {
  const { data, error } = await supabase.from('nr_tracking_entries').update({
    dashboard_pushed_at: new Date().toISOString(),
    dashboard_pushed_by: pushedBy,
  }).eq('id', id).select('*').single()
  throwIfError(error, 'Could not push sale to dashboard')
  return dbToNRTrackingEntry(data as DbNRTrackingEntry)
}

export async function dbMarkNRSaleDashboardPushed(saleId: string, pushedBy: string): Promise<NRTrackingEntry[]> {
  const { data, error } = await supabase.from('nr_tracking_entries').update({
    dashboard_pushed_at: new Date().toISOString(), dashboard_pushed_by: pushedBy,
  }).eq('sale_id', saleId).select('*')
  throwIfError(error, 'Could not push sale to dashboard')
  return ((data ?? []) as DbNRTrackingEntry[]).map(dbToNRTrackingEntry)
}

export async function dbMarkNRTrackingSourcePushed(id: string, pushedBy: string): Promise<NRTrackingEntry> {
  const now = new Date().toISOString()
  const { data, error } = await supabase.from('nr_tracking_entries').update({
    dashboard_pushed_at: now,
    dashboard_pushed_by: pushedBy,
    source_pushed_at: now,
    source_pushed_by: pushedBy,
  }).eq('id', id).select('*').single()
  throwIfError(error, 'Could not mark sale as source-pushed')
  return dbToNRTrackingEntry(data as DbNRTrackingEntry)
}

export async function dbMarkNRSaleSourcePushed(saleId: string, pushedBy: string): Promise<NRTrackingEntry[]> {
  const now = new Date().toISOString()
  const { data, error } = await supabase.from('nr_tracking_entries').update({
    dashboard_pushed_at: now, dashboard_pushed_by: pushedBy, source_pushed_at: now, source_pushed_by: pushedBy,
  }).eq('sale_id', saleId).select('*')
  throwIfError(error, 'Could not mark sale as source-pushed')
  return ((data ?? []) as DbNRTrackingEntry[]).map(dbToNRTrackingEntry)
}

export async function dbDeleteNRSale(saleId: string) {
  const { error } = await supabase.from('nr_tracking_entries').delete().eq('sale_id', saleId)
  throwIfError(error, 'Could not delete sale')
}

export async function dbSaveScheduleSnapshot(storeId: string, employees: Employee[], shifts: Shift[]) {
  const sid = normalizeStoreId(storeId)
  const snapshotEmployees = employees.filter((employee) => normalizeStoreId(employee.storeId ?? sid) === sid)
  const snapshotShifts = shifts.filter((shift) => normalizeStoreId(shift.storeId ?? sid) === sid)
  useSyncStore.getState().setSync('schedule', 'saving', 'Saving schedule snapshot')
  if (snapshotEmployees.length > 0) {
    const { error } = await supabase.from('employees').upsert(snapshotEmployees.map((e, index) => ({
      id: e.id,
      store_id: sid,
      name: e.name,
      role: e.role,
      color: e.color,
      sort_order: e.sortOrder ?? index,
    })))
    if (error && isMissingEmployeeSortColumnError(error)) {
      const legacy = await supabase.from('employees').upsert(snapshotEmployees.map((e) => ({
        id: e.id,
        store_id: sid,
        name: e.name,
        role: e.role,
        color: e.color,
      })))
      throwIfError(legacy.error, 'Could not save schedule employees')
    } else {
      throwIfError(error, 'Could not save schedule employees')
    }
  }

  if (snapshotShifts.length > 0) {
    const { error } = await supabase.from('shifts').upsert(snapshotShifts.map((s) => ({
      id: s.id,
      store_id: sid,
      employee_id: s.employeeId,
      date: s.date,
      start_time: s.startTime,
      end_time: s.endTime,
      type: s.type,
      note: s.note ?? '',
    })))
    throwIfError(error, 'Could not save schedule shifts')
  }

  const [existingEmployees, existingShifts] = await Promise.all([
    dbGetEmployees(sid),
    dbGetShifts(sid),
  ])
  const snapshotEmployeeIds = new Set(snapshotEmployees.map((employee) => employee.id))
  const snapshotShiftIds = new Set(snapshotShifts.map((shift) => shift.id))
  const employeeIdsToDelete = existingEmployees.filter((employee) => !snapshotEmployeeIds.has(employee.id)).map((employee) => employee.id)
  const shiftIdsToDelete = existingShifts.filter((shift) => !snapshotShiftIds.has(shift.id)).map((shift) => shift.id)

  if (shiftIdsToDelete.length > 0) {
    const { error } = await supabase.from('shifts').delete().in('id', shiftIdsToDelete)
    throwIfError(error, 'Could not remove deleted schedule shifts')
  }
  if (employeeIdsToDelete.length > 0) {
    const { error } = await supabase.from('employees').delete().in('id', employeeIdsToDelete)
    throwIfError(error, 'Could not remove deleted schedule employees')
  }

  const [savedEmployees, savedShifts] = await Promise.all([
    dbGetEmployees(sid),
    dbGetShifts(sid),
  ])

  const employeeIds = new Set(savedEmployees.map((employee) => employee.id))
  const shiftIds = new Set(savedShifts.map((shift) => shift.id))
  const missingEmployees = snapshotEmployees.filter((employee) => !employeeIds.has(employee.id))
  const missingShifts = snapshotShifts.filter((shift) => !shiftIds.has(shift.id))
  const extraEmployees = savedEmployees.filter((employee) => !snapshotEmployeeIds.has(employee.id))
  const extraShifts = savedShifts.filter((shift) => !snapshotShiftIds.has(shift.id))

  if (missingEmployees.length > 0 || missingShifts.length > 0 || extraEmployees.length > 0 || extraShifts.length > 0) {
    useSyncStore.getState().setSync('schedule', 'error', 'Schedule validation failed')
    throw new Error(`Schedule validation failed: ${missingEmployees.length} employees and ${missingShifts.length} shifts were missing; ${extraEmployees.length} employees and ${extraShifts.length} shifts were not removed`)
  }
  useSyncStore.getState().setSync('schedule', 'synced', `${snapshotEmployees.length} employees and ${snapshotShifts.length} shifts confirmed`)
}

function logOptionalScheduleExceptionsWarning(action: string, error: unknown) {
  if (!isMissingTableError(error)) return false
  if (!optionalScheduleExceptionsWarningShown) {
    optionalScheduleExceptionsWarningShown = true
    console.warn(`Schedule exceptions table is not available in this Supabase Database Sync project; ${action} will stay local until migration is applied.`)
  }
  return true
}

// ── Goals ─────────────────────────────────────────────────────────────────────

function goalToDb(g: Goal, storeId: string) {
  return {
    id: g.id, store_id: normalizeStoreId(storeId), title: g.title, description: g.description,
    category: g.category, target: g.target, current_val: g.current,
    unit: g.unit, deadline: g.deadline, color: g.color,
    daily_target: g.dailyTarget ?? 1, daily_log: g.dailyLog ?? {},
    milestones: g.milestones,
  }
}

function dbToGoal(r: DbGoal): Goal {
  return {
    id: r.id, title: r.title, description: r.description, category: r.category,
    storeId: r.store_id,
    target: r.target, current: r.current_val, unit: r.unit, deadline: r.deadline,
    color: r.color, dailyTarget: r.daily_target ?? 1, dailyLog: r.daily_log ?? {},
    milestones: r.milestones ?? [], createdAt: r.created_at,
  }
}

export async function dbGetGoals(storeId: string): Promise<Goal[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('goals').select('*').eq('store_id', sid).order('created_at')
  throwIfError(error, 'Could not load goals')
  return (data ?? []).map(dbToGoal)
}

export async function dbInsertGoal(g: Goal, storeId: string) {
  const sid = normalizeStoreId(storeId)
  const isSnapshotGoal = g.category === SNAPSHOT_CATEGORY && g.description.startsWith(SNAPSHOT_PREFIX)

  if (isSnapshotGoal) {
    const { data: existing, error: existingError } = await supabase
      .from('goals')
      .select('id')
      .eq('store_id', sid)
      .eq('category', SNAPSHOT_CATEGORY)
      .eq('description', g.description)
      .maybeSingle()
    throwIfError(existingError, 'Could not load existing snapshot goal')
    if (existing?.id) {
      await dbUpdateGoal(String(existing.id), {
        title: g.title,
        target: g.target,
        current: g.current,
        unit: g.unit,
        deadline: g.deadline,
        color: g.color,
        dailyTarget: g.dailyTarget,
        milestones: g.milestones,
      })
      return
    }
  }

  const { error } = await supabase.from('goals').insert(goalToDb(g, sid))
  if (error?.code === '23505' && isSnapshotGoal) {
    const { data: existing, error: existingError } = await supabase
      .from('goals')
      .select('id')
      .eq('store_id', sid)
      .eq('category', SNAPSHOT_CATEGORY)
      .eq('description', g.description)
      .maybeSingle()
    throwIfError(existingError, 'Could not load existing snapshot goal')
    if (existing?.id) {
      await dbUpdateGoal(String(existing.id), {
        title: g.title,
        target: g.target,
        current: g.current,
        unit: g.unit,
        deadline: g.deadline,
        color: g.color,
        dailyTarget: g.dailyTarget,
        milestones: g.milestones,
      })
      return
    }
  }
  throwIfError(error, 'Could not save goal')
}

export async function dbUpdateGoal(id: string, patch: Partial<Goal>) {
  const dbPatch: DbGoalPatch = {}
  if (patch.title       !== undefined) dbPatch.title        = patch.title
  if (patch.description !== undefined) dbPatch.description  = patch.description
  if (patch.category    !== undefined) dbPatch.category     = patch.category
  if (patch.target      !== undefined) dbPatch.target       = patch.target
  if (patch.current     !== undefined) dbPatch.current_val  = patch.current
  if (patch.unit        !== undefined) dbPatch.unit         = patch.unit
  if (patch.deadline    !== undefined) dbPatch.deadline     = patch.deadline
  if (patch.color       !== undefined) dbPatch.color        = patch.color
  if (patch.dailyTarget !== undefined) dbPatch.daily_target = patch.dailyTarget
  if (patch.dailyLog    !== undefined) dbPatch.daily_log    = patch.dailyLog
  if (patch.milestones  !== undefined) dbPatch.milestones   = patch.milestones
  const { error } = await supabase.from('goals').update(dbPatch).eq('id', id)
  throwIfError(error, 'Could not update goal')
}

export async function dbDeleteGoal(id: string) {
  const { error } = await supabase.from('goals').delete().eq('id', id)
  throwIfError(error, 'Could not delete goal')
}

const SNAPSHOT_CATEGORY = 'Performance Snapshot'
const SNAPSHOT_PREFIX = 'source-snapshot:'

/** Saves today's numbers for every store. Runs on the server, which checks for manager access. */
export async function dbForceEodSnapshot(): Promise<EodSnapshotFunctionResult> {
  return invokeFunction<EodSnapshotFunctionResult>('snapshot-eod', { force: true }, 'Could not save the end-of-day snapshot')
}

// ── Announcements ─────────────────────────────────────────────────────────────

export async function dbGetAnnouncements(storeId: string): Promise<Announcement[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('announcements').select('*').in('store_id', [sid, GLOBAL_ANNOUNCEMENT_STORE_ID]).order('created_at')
  throwIfError(error, 'Could not load announcements')
  return (data ?? []).map(dbToAnnouncement)
}

function dbToAnnouncement(r: DbAnnouncement): Announcement {
  return { id: r.id, storeId: r.store_id, text: r.text, priority: r.priority, startAt: r.start_at ?? undefined, endAt: r.end_at ?? undefined, createdAt: r.created_at }
}

export async function dbInsertAnnouncement(a: Announcement, storeId: string) {
  const sid = storeId === GLOBAL_ANNOUNCEMENT_STORE_ID ? GLOBAL_ANNOUNCEMENT_STORE_ID : normalizeStoreId(storeId)
  const row = {
    id: a.id, store_id: sid, text: a.text, priority: a.priority,
    start_at: a.startAt ?? null, end_at: a.endAt ?? null,
  }
  const { error } = await supabase.from('announcements').insert(row)
  if (error && isMissingAnnouncementPeriodColumnError(error)) {
    const legacy = await supabase.from('announcements').insert({
      id: a.id, store_id: sid, text: a.text, priority: a.priority,
    })
    throwIfError(legacy.error, 'Could not save announcement')
    return
  }
  throwIfError(error, 'Could not save announcement')
}

export async function dbUpdateAnnouncement(id: string, patch: Partial<Announcement>) {
  const dbPatch: DbAnnouncementPatch = {}
  if (patch.text !== undefined) dbPatch.text = patch.text
  if (patch.priority !== undefined) dbPatch.priority = patch.priority
  if (patch.startAt !== undefined) dbPatch.start_at = patch.startAt || null
  if (patch.endAt !== undefined) dbPatch.end_at = patch.endAt || null
  const { error } = await supabase.from('announcements').update(dbPatch).eq('id', id)
  if (error && isMissingAnnouncementPeriodColumnError(error)) {
    const legacyPatch = { ...dbPatch }
    delete legacyPatch.start_at
    delete legacyPatch.end_at
    if (Object.keys(legacyPatch).length === 0) return
    const legacy = await supabase.from('announcements').update(legacyPatch).eq('id', id)
    throwIfError(legacy.error, 'Could not update announcement')
    return
  }
  throwIfError(error, 'Could not update announcement')
}

export async function dbDeleteAnnouncement(id: string) {
  const { error } = await supabase.from('announcements').delete().eq('id', id)
  throwIfError(error, 'Could not delete announcement')
}

// ── Settings ──────────────────────────────────────────────────────────────────

export async function dbGetSettings(storeId: string): Promise<DbSettings | null> {
  const sid = normalizeStoreId(storeId)
  let { data, error } = await supabase
    .from('app_settings').select('*').eq('store_id', sid).maybeSingle()
  if (error && isMissingStoreHoursColumnError(error)) {
    const legacy = await supabase
      .from('app_settings')
      .select('store_id, company_name, store_number, slide_interval, dealer_nickname, dealer_location')
      .eq('store_id', sid)
      .maybeSingle()
    data = legacy.data ? { ...legacy.data, store_hours: normalizeStoreHours(null) } : null
    error = legacy.error
  }
  throwIfError(error, 'Could not load app settings')
  const settings = data ? { ...(data as DbSettings), store_hours: normalizeStoreHours((data as DbSettings).store_hours) } : null
  if (settings) setDealerOverride(settings)
  return settings
}

export async function dbGetStores(): Promise<StoreSummary[]> {
  let { data, error } = await supabase
    .from('app_settings')
    .select('*')
    .order('store_id')
  if (error && isMissingStoreHoursColumnError(error)) {
    const legacy = await supabase
      .from('app_settings')
      .select('store_id, company_name, store_number, slide_interval, dealer_nickname, dealer_location')
      .order('store_id')
    data = (legacy.data ?? []).map((row) => ({ ...row, store_hours: normalizeStoreHours(null) }))
    error = legacy.error
  }
  throwIfError(error, 'Could not load stores')
  const stores = (data ?? []).map((store) => ({
    ...store,
    store_id: normalizeStoreId(store.store_id),
    store_hours: normalizeStoreHours((store as DbSettings).store_hours),
  })) as StoreSummary[]
  setDealerOverrides(stores)
  return stores
}

export async function dbDeleteSettings(storeId: string) {
  const { error } = await supabase.from('app_settings').delete().eq('store_id', normalizeStoreId(storeId))
  throwIfError(error, 'Could not remove store')
}

export async function dbUpdateSettings(storeId: string, patch: Partial<Omit<DbSettings, 'store_id'>>) {
  const sid = normalizeStoreId(storeId)
  useSyncStore.getState().setSync('settings', 'saving', 'Saving app settings')
  const normalizedPatch = patch.store_hours !== undefined ? { ...patch, store_hours: normalizeStoreHours(patch.store_hours) } : patch
  const { error } = await supabase.from('app_settings').upsert({ store_id: sid, ...normalizedPatch })
  if (error && isMissingStoreHoursColumnError(error)) {
    useSyncStore.getState().setSync('settings', 'error', 'Store hours column is missing in Supabase Database Sync')
    throw new Error('Supabase Database Sync is missing the app_settings.store_hours column. Run the latest schema.sql migration.')
  }
  if (error && isSupabaseError(error) && /dealer_(nickname|location)|schema cache/i.test(error.message ?? '')) {
    const legacyPatch = { ...normalizedPatch }
    delete legacyPatch.dealer_nickname
    delete legacyPatch.dealer_location
    const legacy = await supabase.from('app_settings').upsert({ store_id: sid, ...legacyPatch })
    if (!legacy.error) {
      useSyncStore.getState().setSync('settings', 'error', 'Store nickname/location columns are missing in Supabase Database Sync')
      throw new Error('Supabase Database Sync is missing dealer_nickname and dealer_location columns. Run the app_settings store label migration.')
    }
  }
  if (error) useSyncStore.getState().setSync('settings', 'error', isSupabaseError(error) ? error.message ?? 'Settings sync failed' : 'Settings sync failed')
  throwIfError(error, 'Could not save app settings')
  setDealerOverride({ store_id: sid, dealer_nickname: patch.dealer_nickname, dealer_location: patch.dealer_location })
  useSyncStore.getState().setSync('settings', 'synced', 'Settings confirmed in Supabase Database Sync')
}

// ── Kiosk enrollment ──────────────────────────────────────────────────────────

export type KioskEnrollmentStatus = 'pending' | 'approved' | 'rejected'
export type KioskRemoteCommand = 'refresh' | 'update'

export type KioskEnrollment = {
  id: string
  pairing_code: string
  status: KioskEnrollmentStatus
  store_id: string | null
  display_name: string | null
  device_label: string | null
  user_agent: string | null
  created_at: string
  approved_at: string | null
  last_seen_at: string | null
  command: KioskRemoteCommand | null
  command_issued_at: string | null
  command_ack_at: string | null
}

/** What a display knows about itself. The token never reaches the admin screens. */
export type PairingDisplay = KioskEnrollment & { device_token: string }

type DbKioskEnrollmentPatch = Partial<{
  status: KioskEnrollmentStatus
  store_id: string | null
  display_name: string | null
  device_label: string | null
  user_agent: string | null
  approved_at: string | null
  last_seen_at: string | null
  command: KioskRemoteCommand | null
  command_issued_at: string | null
  command_ack_at: string | null
}>

function kioskEnrollmentFromDb(row: KioskEnrollment): KioskEnrollment {
  return {
    ...row,
    store_id: row.store_id ? normalizeStoreId(row.store_id) : null,
  }
}

export async function dbCreateKioskEnrollment(deviceLabel = 'Browser display'): Promise<PairingDisplay> {
  await ensureDevice()
  const { data, error } = await supabase.rpc('luna_kiosk_start', { p_label: deviceLabel, p_user_agent: navigator.userAgent })
  throwIfError(error, 'Could not start display pairing')
  return kioskEnrollmentFromDb(data as PairingDisplay) as PairingDisplay
}

/** Checks in with the server. An approved display gets access to its store here. */
export async function dbCheckKiosk(deviceToken: string): Promise<PairingDisplay | null> {
  await ensureDevice()
  const { data, error } = await supabase.rpc('luna_kiosk_check', { p_token: deviceToken })
  throwIfError(error, 'Could not check this display')
  return data ? kioskEnrollmentFromDb(data as PairingDisplay) as PairingDisplay : null
}

export async function dbAckKioskCommand(deviceToken: string) {
  const { error } = await supabase.rpc('luna_kiosk_ack', { p_token: deviceToken })
  throwIfError(error, 'Could not confirm the display command')
}

export async function dbGetKioskEnrollments(): Promise<KioskEnrollment[]> {
  const { data, error } = await supabase
    .from('kiosk_enrollments')
    .select('id, pairing_code, status, store_id, display_name, device_label, user_agent, created_at, approved_at, last_seen_at, command, command_issued_at, command_ack_at')
    .order('created_at', { ascending: false })
    .limit(30)
  throwIfError(error, 'Could not load displays')
  return ((data ?? []) as KioskEnrollment[]).map(kioskEnrollmentFromDb)
}

export async function dbUpdateKioskEnrollment(id: string, patch: DbKioskEnrollmentPatch) {
  const normalizedPatch = {
    ...patch,
    ...(patch.store_id !== undefined ? { store_id: patch.store_id ? normalizeStoreId(patch.store_id) : null } : {}),
  }
  const { error } = await supabase
    .from('kiosk_enrollments')
    .update(normalizedPatch)
    .eq('id', id)
  throwIfError(error, 'Could not update kiosk enrollment')
}

export async function dbDeleteKioskEnrollment(id: string) {
  const { error } = await supabase
    .from('kiosk_enrollments')
    .delete()
    .eq('id', id)
  throwIfError(error, 'Could not delete kiosk display')
}

export async function dbIssueKioskCommand(id: string, command: KioskRemoteCommand) {
  try {
    return await dbUpdateKioskEnrollment(id, {
      command,
      command_issued_at: new Date().toISOString(),
      command_ack_at: null,
    })
  } catch (error) {
    if (isMissingKioskCommandColumnError(error)) {
      throw new Error('Remote command columns are missing in Supabase Database Sync. Run migration 20260615001000_kiosk_remote_commands.sql, then retry after the schema cache refreshes.')
    }
    throw error
  }
}

// ── Tasks ─────────────────────────────────────────────────────────────────────

type DbTask = {
  id: string; store_id: string; title: string; category: string
  sort_order: number; completed_date: string | null; created_at: string
}

function taskToDb(t: Task, storeId: string) {
  return {
    id: t.id, store_id: normalizeStoreId(storeId), title: t.title, category: t.category,
    sort_order: t.sortOrder, completed_date: t.completedDate ?? null,
  }
}

function dbToTask(r: DbTask): Task {
  return {
    id: r.id, title: r.title, category: r.category as TaskCategory,
    storeId: r.store_id,
    sortOrder: r.sort_order, completedDate: r.completed_date ?? null,
    createdAt: r.created_at,
  }
}

export async function dbGetTasks(storeId: string): Promise<Task[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('tasks').select('*').eq('store_id', sid).order('sort_order').order('created_at')
  if (logOptionalTasksWarning('task data', error)) return []
  throwIfError(error, 'Could not load tasks')
  return (data ?? []).map(dbToTask)
}

export async function dbInsertTask(t: Task, storeId: string) {
  const { error } = await supabase.from('tasks').insert(taskToDb(t, storeId))
  if (!logOptionalTasksWarning('new tasks', error)) throwIfError(error, 'Could not save task')
}

export async function dbUpdateTask(id: string, patch: Partial<Task>) {
  const dbPatch: DbTaskPatch = {}
  if (patch.title         !== undefined) dbPatch.title          = patch.title
  if (patch.category      !== undefined) dbPatch.category       = patch.category
  if (patch.sortOrder     !== undefined) dbPatch.sort_order     = patch.sortOrder
  if (patch.completedDate !== undefined) dbPatch.completed_date = patch.completedDate
  const { error } = await supabase.from('tasks').update(dbPatch).eq('id', id)
  if (!logOptionalTasksWarning('task updates', error)) throwIfError(error, 'Could not update task')
}

export async function dbDeleteTask(id: string) {
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  if (!logOptionalTasksWarning('task deletion', error)) throwIfError(error, 'Could not delete task')
}

export async function dbSaveTasksSnapshot(storeId: string, tasks: Task[]) {
  const sid = normalizeStoreId(storeId)
  useSyncStore.getState().setSync('tasks', 'saving', 'Saving task snapshot')
  if (tasks.length > 0) {
    const { error } = await supabase.from('tasks').upsert(tasks.map((t) => taskToDb(t, t.storeId ?? sid)))
    if (logOptionalTasksWarning('tasks', error)) {
      throw new Error('Tasks table is not available in this Supabase Database Sync project')
    }
    throwIfError(error, 'Could not save tasks')
  }

  const savedTasks = await dbGetTasks(sid)
  const savedIds = new Set(savedTasks.map((task) => task.id))
  const missingTasks = tasks.filter((task) => normalizeStoreId(task.storeId ?? sid) === sid && !savedIds.has(task.id))

  if (missingTasks.length > 0) {
    useSyncStore.getState().setSync('tasks', 'error', 'Task validation failed')
    throw new Error(`Task validation failed: ${missingTasks.length} tasks were not confirmed in Supabase Database Sync`)
  }
  useSyncStore.getState().setSync('tasks', 'synced', `${tasks.length} tasks confirmed`)
}

// ── Commission snapshots ─────────────────────────────────────────────────────

function commissionSnapshotToDb(snapshot: CommissionSnapshot, storeId: string): DbCommissionSnapshotPatch & { id: string } {
  return {
    id: snapshot.id,
    store_id: normalizeStoreId(storeId),
    snapshot_date: snapshot.snapshotDate,
    employee_name: snapshot.employeeName,
    commission: snapshot.commission,
    commission_opportunity: snapshot.commissionOpportunity,
    accessories: snapshot.accessories,
    accessory_goal: snapshot.accessoryGoal,
    revenue: snapshot.revenue,
    revenue_goal: snapshot.revenueGoal,
    vaf: snapshot.vaf,
    vaf_goal: snapshot.vafGoal,
    voice_lines: snapshot.voiceLines,
    voice_lines_goal: snapshot.voiceLinesGoal,
    bts: snapshot.bts,
    bts_goal: snapshot.btsGoal,
    notes: snapshot.notes,
    sort_order: snapshot.sortOrder,
    updated_by: snapshot.updatedBy ?? '',
    updated_at: snapshot.updatedAt ?? new Date().toISOString(),
  }
}

export function dbToCommissionSnapshot(row: DbCommissionSnapshot): CommissionSnapshot {
  return {
    id: row.id,
    storeId: row.store_id,
    snapshotDate: row.snapshot_date,
    employeeName: row.employee_name,
    commission: row.commission ?? 0,
    commissionOpportunity: row.commission_opportunity ?? 0,
    accessories: row.accessories ?? 0,
    accessoryGoal: row.accessory_goal ?? 0,
    revenue: row.revenue ?? 0,
    revenueGoal: row.revenue_goal ?? 0,
    vaf: row.vaf ?? 0,
    vafGoal: row.vaf_goal ?? 0,
    voiceLines: row.voice_lines ?? 0,
    voiceLinesGoal: row.voice_lines_goal ?? 0,
    bts: row.bts ?? 0,
    btsGoal: row.bts_goal ?? 0,
    notes: row.notes ?? '',
    sortOrder: row.sort_order ?? 0,
    updatedBy: row.updated_by ?? '',
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  }
}

export async function dbGetCommissionSnapshots(storeId: string): Promise<CommissionSnapshot[]> {
  const sid = normalizeStoreId(storeId)
  const { data, error } = await supabase
    .from('commission_snapshots')
    .select('*')
    .eq('store_id', sid)
    .order('snapshot_date', { ascending: false })
    .order('sort_order')
    .order('created_at')
  if (logOptionalCommissionSnapshotsWarning('commission snapshot data', error)) return []
  throwIfError(error, 'Could not load commission snapshots')
  return ((data ?? []) as DbCommissionSnapshot[]).map(dbToCommissionSnapshot)
}

export async function dbUpsertCommissionSnapshot(snapshot: Partial<CommissionSnapshot> & { id: string }, storeId?: string) {
  const dbPatch: DbCommissionSnapshotPatch = { updated_at: new Date().toISOString() }
  if (snapshot.storeId !== undefined || storeId !== undefined) dbPatch.store_id = normalizeStoreId(snapshot.storeId ?? storeId ?? '')
  if (snapshot.snapshotDate !== undefined) dbPatch.snapshot_date = snapshot.snapshotDate
  if (snapshot.employeeName !== undefined) dbPatch.employee_name = snapshot.employeeName
  if (snapshot.commission !== undefined) dbPatch.commission = snapshot.commission
  if (snapshot.commissionOpportunity !== undefined) dbPatch.commission_opportunity = snapshot.commissionOpportunity
  if (snapshot.accessories !== undefined) dbPatch.accessories = snapshot.accessories
  if (snapshot.accessoryGoal !== undefined) dbPatch.accessory_goal = snapshot.accessoryGoal
  if (snapshot.revenue !== undefined) dbPatch.revenue = snapshot.revenue
  if (snapshot.revenueGoal !== undefined) dbPatch.revenue_goal = snapshot.revenueGoal
  if (snapshot.vaf !== undefined) dbPatch.vaf = snapshot.vaf
  if (snapshot.vafGoal !== undefined) dbPatch.vaf_goal = snapshot.vafGoal
  if (snapshot.voiceLines !== undefined) dbPatch.voice_lines = snapshot.voiceLines
  if (snapshot.voiceLinesGoal !== undefined) dbPatch.voice_lines_goal = snapshot.voiceLinesGoal
  if (snapshot.bts !== undefined) dbPatch.bts = snapshot.bts
  if (snapshot.btsGoal !== undefined) dbPatch.bts_goal = snapshot.btsGoal
  if (snapshot.notes !== undefined) dbPatch.notes = snapshot.notes
  if (snapshot.sortOrder !== undefined) dbPatch.sort_order = snapshot.sortOrder
  if (snapshot.updatedBy !== undefined) dbPatch.updated_by = snapshot.updatedBy

  const isInsert = Boolean(
    dbPatch.store_id
    && dbPatch.snapshot_date
    && dbPatch.employee_name !== undefined
    && snapshot.createdAt !== undefined
  )

  const request = isInsert
    ? supabase.from('commission_snapshots').upsert(commissionSnapshotToDb(snapshot as CommissionSnapshot, dbPatch.store_id ?? storeId ?? ''))
    : supabase.from('commission_snapshots').update(dbPatch).eq('id', snapshot.id)
  const { error } = await request
  if (!logOptionalCommissionSnapshotsWarning('commission snapshot updates', error)) {
    throwIfError(error, 'Could not save commission snapshot')
  }
}

export async function dbDeleteCommissionSnapshot(id: string) {
  const { error } = await supabase.from('commission_snapshots').delete().eq('id', id)
  if (!logOptionalCommissionSnapshotsWarning('commission snapshot deletion', error)) {
    throwIfError(error, 'Could not delete commission snapshot')
  }
}
