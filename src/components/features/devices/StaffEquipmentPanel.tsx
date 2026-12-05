import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { getManagerToken } from '../../../lib/managerSession'
import { useUiStore } from '../../../store/uiStore'
import { supabase } from '../../../lib/supabase'
import { useScheduleStore } from '../../../store/scheduleStore'
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Input'
import { Modal } from '../../ui/Modal'

type EquipmentDraft = {
  id: string
  employee_name: string | null
  remo_serial: string | null
  mobi_serial: string | null
  revision: number | null
}

function normalizeMobi(value: string) {
  const trimmed = value.trim()
  return trimmed.replace(/^([0-9]{3})([0-9]{3})([0-9]{3})$/, '$1-$2-$3')
}

export function StaffEquipmentPanel({ storeId }: { storeId: string }) {
  const accessId = useUiStore((state) => state.accessId)
  const token = getManagerToken(accessId)
  const [entries, setEntries] = useState<EquipmentDraft[] | null>(null)
  const [draft, setDraft] = useState<EquipmentDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const employees = useScheduleStore((state) => state.employees)
  const rosterId = useId()

  const request = useCallback(async (entry?: EquipmentDraft, signal?: AbortSignal) => {
    if (!token) return
    setBusy(true)
    setError('')
    try {
      const query = supabase.rpc('manage_staff_equipment_session', {
        p_store_id: storeId,
        p_token: token,
        ...(entry ? { p_entry: entry } : {}),
      })
      const { data, error: failure } = await (signal ? query.abortSignal(signal) : query)
      if (signal?.aborted) return
      if (failure) {
        if (failure.code === '42501') {
          setEntries(null)
          setDraft(null)
        }
        setError(failure.code === 'PGRST202' || failure.code === '42883'
          ? 'Staff Equipment is awaiting database setup.'
          : failure.message)
        return
      }
      setEntries(data as EquipmentDraft[])
      setDraft(null)
    } catch {
      if (!signal?.aborted) setError('Could not reach the inventory. Try again.')
    } finally {
      if (!signal?.aborted) setBusy(false)
    }
  }, [storeId, token])

  useEffect(() => {
    const controller = new AbortController()
    void request(undefined, controller.signal)
    return () => controller.abort()
  }, [request])

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!draft || busy) return
    const employee = draft.employee_name?.trim() || null
    const remo = draft.remo_serial?.trim().toUpperCase() || null
    const mobi = normalizeMobi(draft.mobi_serial ?? '') || null
    if (!remo && !mobi) return setError('Enter at least one serial number.')
    if (remo && !/^[A-Z0-9]{1,40}$/.test(remo)) return setError('Use only letters and numbers for the REMO serial.')
    if (mobi && !/^[0-9]{3}-[0-9]{3}-[0-9]{3}$/.test(mobi)) return setError('Enter the nine-digit Mobi serial in XXX-XXX-XXX format.')
    void request({ ...draft, employee_name: employee, remo_serial: remo, mobi_serial: mobi })
  }

  const edit = (entry: EquipmentDraft | null) => {
    setError('')
    setDraft(entry ?? {
      id: crypto.randomUUID(),
      employee_name: null,
      remo_serial: null,
      mobi_serial: null,
      revision: null,
    })
  }

  return (
    <section aria-label="Staff Equipment" className="flex flex-col gap-4 p-4 md:p-6">
      {!token ? (
        <p className="text-sm text-[var(--text-secondary)]">Sign out of LunaDash and sign back in with your manager PIN to open Staff Equipment.</p>
      ) : entries === null ? (
        <div className="flex items-center gap-2">
          {busy && <p role="status" className="text-sm text-[var(--text-secondary)]">Loading inventory…</p>}
          {!busy && <Button onClick={() => void request()}>Retry</Button>}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => edit(null)} disabled={busy} icon={<Plus size={15} />}>Add Equipment</Button>
            <Button onClick={() => void request()} loading={busy} icon={<RefreshCw size={15} />}>Refresh</Button>
          </div>
          {entries.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">No staff equipment has been recorded for this store.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <table className="w-full min-w-[33rem] text-left text-sm">
                <thead className="bg-[var(--surface-2)] text-[var(--text-secondary)]">
                  <tr>
                    <th scope="col" className="p-3">Employee</th>
                    <th scope="col" className="p-3">REMO Serial</th>
                    <th scope="col" className="p-3">Mobi Serial</th>
                    <th scope="col" className="p-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id} className="border-t border-[var(--border)]">
                      <th scope="row" className="p-3 font-medium">{entry.employee_name ?? 'Unassigned'}</th>
                      <td className="p-3 font-mono">{entry.remo_serial ?? '—'}</td>
                      <td className="p-3 font-mono">{entry.mobi_serial ?? '—'}</td>
                      <td className="p-3 text-right">
                        <Button size="sm" variant="ghost" onClick={() => edit(entry)} disabled={busy}
                          aria-label={`Edit ${entry.employee_name ?? 'unassigned equipment'}`}>Edit</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {error && !draft && <p role="alert" className="text-sm text-[var(--status-danger-text)]">{error}</p>}

      <Modal open={!!draft} title={draft?.revision ? 'Edit Equipment' : 'Add Equipment'}
        onClose={() => { if (!busy) setDraft(null) }}>
        {draft && (
          <form onSubmit={save} className="flex flex-col gap-3">
            <Input label="Employee" aria-label="Employee" list={rosterId} placeholder="Unassigned"
              helperText="Leave blank for spare equipment." maxLength={120} value={draft.employee_name ?? ''}
              disabled={busy} onChange={(event) => setDraft({ ...draft, employee_name: event.target.value })} />
            <datalist id={rosterId}>{employees.map((employee) => <option key={employee.id} value={employee.name} />)}</datalist>
            <Input label="REMO tablet serial" aria-label="REMO tablet serial" autoCapitalize="characters"
              spellCheck={false} maxLength={40} value={draft.remo_serial ?? ''} disabled={busy}
              onChange={(event) => setDraft({ ...draft, remo_serial: event.target.value })} />
            <Input label="Mobi terminal serial" aria-label="Mobi terminal serial" inputMode="numeric"
              placeholder="XXX-XXX-XXX" maxLength={11} value={draft.mobi_serial ?? ''} disabled={busy}
              onChange={(event) => setDraft({ ...draft, mobi_serial: event.target.value })} />
            {error && <p role="alert" className="text-sm text-[var(--status-danger-text)]">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button disabled={busy} onClick={() => { setDraft(null); setError('') }}>Cancel</Button>
              <Button type="submit" variant="primary" loading={busy}>Save Equipment</Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  )
}
