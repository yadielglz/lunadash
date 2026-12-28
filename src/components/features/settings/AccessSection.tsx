import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight, Plus, Search, Users } from 'lucide-react'
import { useUiStore } from '../../../store/uiStore'
import { dbGetAccessCodes, dbGetStores, type StoreAccessCode } from '../../../lib/supabase'
import { getDealerInfo } from '../../../lib/dealers'
import { groupUsers, lastUsedLabel, seesEveryStore } from '../../../lib/loginUsers'
import { normalizeStoreId } from '../../../lib/storeIds'
import { cn } from '../../../lib/utils'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Input'
import { EmptyState, InlineNotice, ModuleSkeleton, Panel } from '../../ui/ModulePrimitives'
import { UserEditor, type StoreChoice } from './UserEditor'

const storeName = (id: string) => (normalizeStoreId(id) === 'main' ? 'All stores' : getDealerInfo(id)?.location || id)

function storesLabel(user: StoreAccessCode) {
  if (seesEveryStore(user.role)) return 'All stores'
  const others = (user.assigned_store_ids ?? []).filter((id) => id !== user.store_id).length
  return `${storeName(user.store_id)}${others ? ` + ${others} more` : ''}`
}

export function AccessSection() {
  const { accessRole, accessId, storeId } = useUiStore()
  const [users, setUsers] = useState<StoreAccessCode[] | null>(null)
  const [stores, setStores] = useState<StoreChoice[]>([])
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<StoreAccessCode | 'new' | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const canAdd = accessRole === 'admin' || accessRole === 'district_manager'
  const canManage = canAdd || accessRole === 'manager'

  const loadUsers = useCallback(async () => {
    try {
      setUsers(await dbGetAccessCodes())
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load users')
    }
  }, [])

  useEffect(() => {
    if (!canManage) return
    void loadUsers()
    if (!canAdd) return
    dbGetStores()
      .then((rows) => setStores(rows
        .map((row) => normalizeStoreId(row.store_id))
        .filter((id) => id && id !== 'main')
        .map((id) => ({ id, name: storeName(id) }))
        .sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => setStores([]))
  }, [canAdd, canManage, loadUsers])

  const visible = useMemo(() => {
    const here = normalizeStoreId(storeId)
    return (users ?? []).filter((user) => accessRole === 'admin' || (
      (user.assigned_store_ids?.includes(here) || user.store_id === here)
      && (accessRole !== 'manager' || !seesEveryStore(user.role))
    ))
  }, [accessRole, storeId, users])
  const groups = useMemo(() => groupUsers(visible, query, storeName), [query, visible])

  if (!canManage || !accessRole) {
    return <Panel title="Users"><p className="text-sm text-[var(--text-secondary)]">Managers and above can see users.</p></Panel>
  }

  const open = (user: StoreAccessCode | 'new') => { setMessage(''); setEditing(user) }

  return (
    <>
      <div className="space-y-4">
        <div className="flex min-h-10 items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[var(--text)]">Users</h2>
            {users && (
              <p className="text-sm text-[var(--text-secondary)]">
                {visible.length} {visible.length === 1 ? 'login' : 'logins'}{accessRole === 'admin' ? '' : ` for ${storeName(storeId)}`}
              </p>
            )}
          </div>
          {canAdd && <Button variant="primary" className="min-h-11 shrink-0 sm:min-h-0" icon={<Plus size={16} />} onClick={() => open('new')}>Add user</Button>}
        </div>

        {visible.length > 5 && (
          <Input aria-label="Search users" type="search" icon={<Search size={16} />} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, login or store" />
        )}
        {message && <InlineNotice tone="success">{message}</InlineNotice>}
        {error && <InlineNotice tone="danger" action={<Button size="sm" onClick={() => void loadUsers()}>Try again</Button>}>{error}</InlineNotice>}
        {!users && !error && <ModuleSkeleton rows={5} />}
        {users && groups.length === 0 && (
          <EmptyState compact icon={<Users size={20} />} title={query ? 'No users match' : 'No users here yet'} description={query ? 'Try a name, login or store number.' : 'Logins for this store show up here.'} />
        )}

        {groups.map((group) => (
          <section key={group.role} aria-label={group.plural}>
            <h3 className="mb-1.5 px-1 text-sm font-semibold text-[var(--text-secondary)]">{group.plural} <span className="font-normal tabular-nums">{group.users.length}</span></h3>
            <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              {group.users.map((user) => (
                <li key={user.id}>
                  <button type="button" onClick={() => open(user)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--reveal-bg)]">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cn('truncate text-base font-semibold sm:text-sm', user.is_active ? 'text-[var(--text)]' : 'text-[var(--text-secondary)]')}>{user.label || user.dealer_code}</span>
                        {user.id === accessId && <Badge tone="accent" size="xs">You</Badge>}
                        {!user.is_active && <Badge tone="neutral" size="xs">Off</Badge>}
                      </span>
                      <span className="block truncate text-sm text-[var(--text-secondary)] sm:text-xs">{user.dealer_code}, {storesLabel(user)}</span>
                    </span>
                    <span className="shrink-0 text-xs text-[var(--text-secondary)]"><span className="sr-only">Last used: </span>{lastUsedLabel(user.last_used_at)}</span>
                    <ChevronRight size={16} className="shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {editing && (
        <UserEditor
          key={editing === 'new' ? 'new' : editing.id}
          user={editing === 'new' ? null : editing}
          isSelf={editing !== 'new' && editing.id === accessId}
          viewerRole={accessRole}
          viewerStoreId={storeId}
          stores={stores}
          storeName={storeName}
          onClose={() => setEditing(null)}
          onChanged={(text) => { setEditing(null); setMessage(text); void loadUsers() }}
        />
      )}
    </>
  )
}
