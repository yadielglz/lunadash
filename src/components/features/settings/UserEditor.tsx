import { useState, type FormEvent, type ReactNode } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { accessRoleLabel, type AccessRole } from '../../../store/uiStore'
import { dbDeleteAccessCode, dbSaveAccessCode, type AccessCodePatch, type StoreAccessCode } from '../../../lib/supabase'
import { normalizeAccessCode, normalizeStoreId } from '../../../lib/storeIds'
import { USER_ROLES, lastUsedLabel, seesEveryStore } from '../../../lib/loginUsers'
import { cn } from '../../../lib/utils'
import { Button } from '../../ui/Button'
import { Input, Select } from '../../ui/Input'
import { Modal } from '../../ui/Modal'
import { InlineNotice } from '../../ui/ModulePrimitives'

export type StoreChoice = { id: string; name: string }

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 text-sm">
      <dt className="text-[var(--text-secondary)]">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-[var(--text)]">{children}</dd>
    </div>
  )
}

function Action({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[var(--text)]">{title}</p>
        <p className="text-xs text-[var(--text-secondary)]">{detail}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

/** Adds a login when `user` is null. The server has the final say on every change. */
export function UserEditor({ user, isSelf, viewerRole, viewerStoreId, stores, storeName, onClose, onChanged }: {
  user: StoreAccessCode | null
  isSelf: boolean
  viewerRole: AccessRole
  viewerStoreId: string
  stores: StoreChoice[]
  storeName: (id: string) => string
  onClose: () => void
  onChanged: (message: string) => void
}) {
  const isAdmin = viewerRole === 'admin'
  const canAdminister = isAdmin || viewerRole === 'district_manager'
  const currentStore = normalizeStoreId(viewerStoreId)
  const startStore = user ? normalizeStoreId(user.store_id) : currentStore === 'main' ? '' : currentStore
  const [name, setName] = useState(user?.label ?? '')
  const [login, setLogin] = useState(user?.dealer_code ?? '')
  const [pin, setPin] = useState('')
  const [role, setRole] = useState<AccessRole>(user?.role ?? 'employee')
  const [homeStore, setHomeStore] = useState(startStore)
  const [assigned, setAssigned] = useState<string[]>(
    user?.assigned_store_ids?.length ? user.assigned_store_ids.map(normalizeStoreId) : startStore ? [startStore] : [],
  )
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const displayName = user?.label || user?.dealer_code || 'this user'
  // Outside admin, a login is edited from its own home store.
  const wrongStore = Boolean(user) && !isAdmin && startStore !== currentStore
  const roleLocked = !isAdmin && seesEveryStore(role)
  const roles = USER_ROLES.filter((item) => isAdmin || !seesEveryStore(item.role) || item.role === role)
  // Keep every saved value on screen, including stores that are no longer set up.
  const storeChoices = [...stores, ...assigned.filter((id) => !stores.some((store) => store.id === id)).map((id) => ({ id, name: storeName(id) }))]
  const homeChoices = [...stores, ...[startStore].filter((id) => id && id !== 'main' && !stores.some((store) => store.id === id)).map((id) => ({ id, name: storeName(id) }))]

  const run = async (key: string, work: () => Promise<unknown>, message: string) => {
    setBusy(key)
    setError('')
    try {
      await work()
      onChanged(message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not save. Try again.')
      setBusy('')
    }
  }

  const changeHomeStore = (id: string) => {
    // A new login follows its home store, so it never keeps access to the store it was added from.
    const kept = user ? assigned : assigned.filter((store) => store !== homeStore)
    setAssigned(id === 'main' || kept.includes(id) ? kept : [...kept, id])
    setHomeStore(id)
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    const problem = !name.trim() ? 'Enter a name.'
      : !/^[A-Z0-9_-]{2,20}$/.test(login) ? 'The login needs 2 to 20 letters or numbers.'
      : (!user || pin) && !/^\d{4}$/.test(pin) ? 'The PIN needs 4 digits.'
      : canAdminister && !homeStore ? 'Choose a home store.'
      : canAdminister && assigned.length === 0 ? 'Check at least one store.'
      : ''
    if (problem) { setError(problem); return }
    const patch: AccessCodePatch = { label: name.trim() }
    if (pin) patch.pin = pin
    if (canAdminister) {
      patch.role = role
      patch.store_id = homeStore
      patch.assigned_store_ids = assigned
      if (!user || isAdmin) patch.dealer_code = login
    }
    void run('save', () => dbSaveAccessCode(user?.id ?? null, patch), user ? `${patch.label} saved.` : `${patch.label} added.`)
  }

  const setActive = (active: boolean) => {
    if (!user) return
    if (!active && !window.confirm(`Turn off ${displayName}? They are signed out right away and can't sign in until you turn it back on.`)) return
    void run('active', () => dbSaveAccessCode(user.id, { is_active: active }), `${displayName} turned ${active ? 'on' : 'off'}.`)
  }

  const remove = () => {
    if (!user || !window.confirm(`Delete the login for ${displayName}? This cannot be undone.`)) return
    void run('delete', () => dbDeleteAccessCode(user.id), `${displayName} deleted.`)
  }

  return (
    <Modal open title={user ? user.label || user.dealer_code : 'Add user'} subtitle={user ? `${accessRoleLabel(user.role)}${isSelf ? ', this is you' : ''}` : undefined} size="lg" onClose={onClose}>
      <form onSubmit={save} className="space-y-5" autoComplete="off">
        {wrongStore && (
          <InlineNotice tone="info">Their home store is {storeName(startStore)}. Switch to that store to edit this user.</InlineNotice>
        )}
        <fieldset disabled={wrongStore || Boolean(busy)} className="min-w-0 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />
            {(isAdmin || !user) && (
              <Input label="Login" autoCapitalize="characters" autoComplete="off" maxLength={20} value={login} onChange={(event) => setLogin(normalizeAccessCode(event.target.value))} />
            )}
            <Input
              label={user ? 'New PIN' : 'PIN'}
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={4}
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="4 digits"
              helperText={user ? 'Leave blank to keep the current PIN.' : undefined}
            />
          </div>

          {canAdminister && (
            <>
              <div>
                <p id="user-role" className="mb-1.5 text-sm font-medium text-[var(--text-secondary)]">Role</p>
                <div role="radiogroup" aria-labelledby="user-role" className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)]">
                  {roles.map((item) => (
                    <label key={item.role} className={cn('flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2', role === item.role && 'bg-[var(--accent-light)]')}>
                      <input type="radio" name="user-role" className="h-4 w-4 shrink-0 accent-[var(--accent)]" checked={role === item.role} disabled={roleLocked} onChange={() => setRole(item.role)} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-[var(--text)]">{item.label}</span>
                        <span className="block text-xs text-[var(--text-secondary)]">{item.access}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {isAdmin && (
                <Select label="Home store" value={homeStore} onChange={(event) => changeHomeStore(event.target.value)}>
                  <option value="" disabled>Choose a store</option>
                  <option value="main">All stores</option>
                  {homeChoices.map((store) => <option key={store.id} value={store.id}>{store.name === store.id ? store.id : `${store.name} ${store.id}`}</option>)}
                </Select>
              )}

              <div>
                <p id="user-stores" className="text-sm font-medium text-[var(--text-secondary)]">Stores</p>
                {seesEveryStore(role) && <p className="text-xs text-[var(--text-secondary)]">This role can already open every store.</p>}
                <div role="group" aria-labelledby="user-stores" className="mt-1.5 grid overflow-hidden rounded-xl border border-[var(--border)] sm:grid-cols-2">
                  {storeChoices.map((store) => (
                    <label key={store.id} className="-mb-px flex min-h-11 cursor-pointer items-center gap-3 border-b border-[var(--border)] px-3 text-sm">
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                        checked={assigned.includes(store.id)}
                        onChange={() => setAssigned((current) => (current.includes(store.id) ? current.filter((id) => id !== store.id) : [...current, store.id]))}
                      />
                      <span className="min-w-0 flex-1 truncate text-[var(--text)]">{store.name}</span>
                      {store.name !== store.id && <span className="text-xs text-[var(--text-secondary)]">{store.id}</span>}
                    </label>
                  ))}
                  {storeChoices.length === 0 && <p className="px-3 py-4 text-sm text-[var(--text-secondary)]">Stores did not load. Close this and try again.</p>}
                </div>
              </div>
            </>
          )}
        </fieldset>

        {user && (
          <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {!isAdmin && <Fact label="Login">{user.dealer_code}</Fact>}
            {!canAdminister && <Fact label="Store">{storeName(startStore)}</Fact>}
            <Fact label="Last used">{lastUsedLabel(user.last_used_at)}</Fact>
            {!canAdminister && <Fact label="Status">{user.is_active ? 'On' : 'Off'}</Fact>}
          </dl>
        )}

        {user && canAdminister && (
          <div className="!mt-0 divide-y divide-[var(--border)]">
            {user.onboarded_at && (
              <Action title="Welcome intro" detail={`Finished ${new Date(user.onboarded_at).toLocaleDateString()}`}>
                <Button size="sm" className="min-h-11 sm:min-h-0" loading={busy === 'intro'} disabled={Boolean(busy)} onClick={() => void run('intro', () => dbSaveAccessCode(user.id, { reset_onboarding: true }), `${displayName} will see the intro at the next sign-in.`)}>Show again</Button>
              </Action>
            )}
            {!isSelf && (
              <>
                <Action title={user.is_active ? 'Login is on' : 'Login is off'} detail={user.is_active ? 'Turning it off signs them out right away.' : "They can't sign in until you turn it on."}>
                  <Button size="sm" className="min-h-11 sm:min-h-0" loading={busy === 'active'} disabled={Boolean(busy)} onClick={() => setActive(!user.is_active)}>{user.is_active ? 'Turn off' : 'Turn on'}</Button>
                </Action>
                {!wrongStore && (
                  <Action title="Delete user" detail="Removes the login for good.">
                    <Button size="sm" className="min-h-11 sm:min-h-0" variant="danger" icon={<Trash2 size={14} />} loading={busy === 'delete'} disabled={Boolean(busy)} onClick={remove}>Delete</Button>
                  </Action>
                )}
              </>
            )}
          </div>
        )}

        <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 space-y-3 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:-bottom-5 sm:-mx-5 sm:-mb-5 sm:px-5">
          {error && <p role="alert" className="text-sm text-[var(--status-danger-text)]">{error}</p>}
          <div className="flex gap-2 sm:justify-end">
            <Button className="min-h-11 flex-1 sm:flex-none" onClick={onClose}>{wrongStore ? 'Close' : 'Cancel'}</Button>
            {!wrongStore && <Button type="submit" variant="primary" className="min-h-11 flex-1 sm:flex-none" icon={<Check size={15} />} loading={busy === 'save'} disabled={Boolean(busy)}>{user ? 'Save' : 'Add user'}</Button>}
          </div>
        </div>
      </form>
    </Modal>
  )
}
