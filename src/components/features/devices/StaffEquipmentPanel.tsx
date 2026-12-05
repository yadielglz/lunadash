import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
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

function formatEquipmentError(failure: { code?: string; message?: string }) {
  if (failure.code === '42P01' || failure.code === 'PGRST205' || failure.code === '42501') {
    return 'Staff Equipment is awaiting database setup.'
  }
  if (failure.code === '23505') {
    return 'A device with that serial number is already in this store’s inventory.'
  }
  return failure.message || 'Could not reach the inventory. Try again.'
}

export function StaffEquipmentPanel({ storeId }: { storeId: string }) {
  const [entries, setEntries] = useState<EquipmentDraft[] | null>(null)
  const [draft, setDraft] = useState<EquipmentDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const employees = useScheduleStore((state) => state.employees)
  const rosterId = useId()

  const loadEntries = useCallback(async (signal?: AbortSignal) => {
    const query = supabase
      .from('staff_equipment')
      .select('id, employee_name, remo_serial, mobi_serial, revision')
      .eq('store_id', storeId)
      .order('employee_name', { ascending: true, nullsFirst: false })
      .order('id', { ascending: true })
    return signal ? query.abortSignal(signal) : query
  }, [storeId])

  const request = useCallback(async (entry?: EquipmentDraft, signal?: AbortSignal) => {
    setBusy(true)
    setError('')
    try {
      if (entry) {
        if (entry.revision === null) {
          const { error: insertError } = await supabase
            .from('staff_equipment')
            .insert({
              id: entry.id,
              store_id: storeId,
              employee_name: entry.employee_name,
              remo_serial: entry.remo_serial,
              mobi_serial: entry.mobi_serial,
            })
          if (insertError) {
            if (insertError.code === '23505' && insertError.message?.includes('staff_equipment_pkey')) {
              const { data: existing } = await supabase
                .from('staff_equipment')
                .select('employee_name, remo_serial, mobi_serial')
                .eq('id', entry.id)
                .eq('store_id', storeId)
                .maybeSingle()
              const matchesExisting = existing
                && existing.employee_name === entry.employee_name
                && existing.remo_serial === entry.remo_serial
                && existing.mobi_serial === entry.mobi_serial
              if (!matchesExisting) {
                setError('This entry already exists. Refresh the inventory before trying again.')
                return
              }
            } else {
              setError(formatEquipmentError(insertError))
              return
            }
          }
        } else {
          const { data: updated, error: updateError } = await supabase
            .from('staff_equipment')
            .update({
              employee_name: entry.employee_name,
              remo_serial: entry.remo_serial,
              mobi_serial: entry.mobi_serial,
              revision: entry.revision + 1,
            })
            .eq('id', entry.id)
            .eq('store_id', storeId)
            .eq('revision', entry.revision)
            .select('id')
          if (updateError) {
            setError(formatEquipmentError(updateError))
            return
          }
          if (!updated || updated.length === 0) {
            setError('This entry changed. Refresh the inventory before editing it again.')
            return
          }
        }
      }

      const { data, error: failure } = await loadEntries(signal)
      if (signal?.aborted) return
      if (failure) {
        setError(formatEquipmentError(failure))
        return
      }
      setEntries((data ?? []) as EquipmentDraft[])
      setDraft(null)
    } catch {
      if (!signal?.aborted) setError('Could not reach the inventory. Try again.')
    } finally {
      if (!signal?.aborted) setBusy(false)
    }
  }, [loadEntries, storeId])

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
      {entries === null ? (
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
