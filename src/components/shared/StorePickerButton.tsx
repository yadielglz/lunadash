import { useEffect, useState, type ReactNode } from 'react'
import { Check, ChevronsUpDown, RefreshCw, Search, Store } from 'lucide-react'
import { dbGetStores, type StoreSummary } from '../../lib/supabase'
import { normalizeStoreId } from '../../lib/storeIds'
import { useUiStore } from '../../store/uiStore'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'

interface StorePickerButtonProps {
  autoOpen?: boolean
  className?: string
  requireSelection?: boolean
  compact?: boolean
  readOnlyWhenLocked?: boolean
  /** 'identity' shows the children as the trigger, even for people who cannot switch. */
  variant?: 'button' | 'identity'
  children?: ReactNode
}

export function StorePickerButton({
  autoOpen = false,
  className,
  requireSelection = false,
  compact = false,
  readOnlyWhenLocked = false,
  variant = 'button',
  children,
}: StorePickerButtonProps) {
  const storeId = useUiStore((s) => s.storeId)
  const accessRole = useUiStore((s) => s.accessRole)
  const setStoreId = useUiStore((s) => s.setStoreId)
  const canChooseStore = accessRole === 'admin' || accessRole === 'district_manager'
  const [open, setOpen] = useState(autoOpen && canChooseStore)
  const [stores, setStores] = useState<StoreSummary[]>([])
  const [storesLoading, setStoresLoading] = useState(false)
  const [storesError, setStoresError] = useState('')
  const [query, setQuery] = useState('')
  const showMainDashboard = !requireSelection

  const loadStores = async () => {
    setStoresLoading(true)
    setStoresError('')
    try {
      setStores((await dbGetStores()).filter((store) => {
        const id = normalizeStoreId(store.store_id)
        return id && id !== 'main' && id !== 'ADMIN' && id !== 'ADMIN-ADMIN'
      }))
    } catch (err) {
      setStoresError(err instanceof Error ? err.message : 'Could not load stores')
    } finally {
      setStoresLoading(false)
    }
  }

  useEffect(() => {
    if (!autoOpen || !canChooseStore) return
    setOpen(true)
    loadStores()
  }, [autoOpen, canChooseStore])

  if (!canChooseStore) {
    if (variant === 'identity') return <div className="min-w-0 px-1">{children}</div>
    if (!readOnlyWhenLocked) return null

    return (
      <button
        type="button"
        className={className}
        disabled
        title={storeId || 'Store'}
      >
        <Store size={15} />
        <span className={compact ? 'text-2xs font-semibold leading-none tabular-nums' : ''}>{storeId || 'Store'}</span>
      </button>
    )
  }

  const openPicker = () => {
    setQuery('')
    setOpen(true)
    loadStores()
  }

  const closePicker = () => {
    if (requireSelection && storeId === 'main') return
    setOpen(false)
  }

  const chooseStore = (id: string) => {
    const nextStoreId = normalizeStoreId(id)
    if (!nextStoreId || (nextStoreId === 'main' && !showMainDashboard)) return
    setStoreId(nextStoreId)
    setOpen(false)
  }

  const options = [
    ...(showMainDashboard ? [{ id: 'main', name: 'All stores', detail: 'District totals' }] : []),
    ...stores.map((store) => ({
      id: store.store_id,
      name: store.company_name || 'Luna Store',
      detail: store.store_number && store.store_number !== store.store_id ? `${store.store_id}, #${store.store_number}` : store.store_id,
    })),
  ]
  const normalizedQuery = query.trim().toLowerCase()
  const matches = options.filter((option) => `${option.name} ${option.detail}`.toLowerCase().includes(normalizedQuery))

  return (
    <>
      {variant === 'identity' ? (
        <button
          type="button"
          onClick={openPicker}
          title="Change store"
          className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--reveal-bg)]"
        >
          {children}
          <ChevronsUpDown size={16} className="shrink-0 text-[var(--text-tertiary)]" />
        </button>
      ) : (
        <Button className={className} size="sm" variant="ghost" icon={<Store size={15} />} onClick={openPicker}>
          {compact ? <span className="tabular-nums">{storeId || 'Store'}</span> : 'Change store'}
        </Button>
      )}
      <Modal open={open} onClose={closePicker} title="Choose a store" size="sm" contentClassName="p-3 sm:p-3">
        <Input
          autoFocus
          aria-label="Search stores"
          icon={<Search size={16} />}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && matches.length === 1) chooseStore(matches[0].id) }}
          placeholder="Name or store ID"
        />
        <div className="mt-2 max-h-[50dvh] overflow-y-auto">
          {matches.map((option) => {
            const current = normalizeStoreId(option.id) === normalizeStoreId(storeId)
            return (
              <button
                key={option.id}
                type="button"
                aria-current={current || undefined}
                onClick={() => chooseStore(option.id)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${current ? 'bg-[var(--accent-light)]' : 'hover:bg-[var(--reveal-bg)]'}`}
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text)]">{option.name}</span>
                <span className="text-xs tabular-nums text-[var(--text-tertiary)]">{option.detail}</span>
                {current && <Check size={16} className="text-[var(--accent)]" />}
              </button>
            )
          })}
          {!storesLoading && matches.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">No store matches “{query}”.</p>
          )}
          {storesLoading && stores.length === 0 && (
            <p className="px-3 py-4 text-sm text-[var(--text-secondary)]" role="status">Loading stores…</p>
          )}
        </div>
        {storesError && (
          <div className="mt-2 flex items-center justify-between gap-2 px-3 text-sm text-[var(--status-danger-text)]" role="alert">
            {storesError}
            <Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} onClick={loadStores} loading={storesLoading}>Try again</Button>
          </div>
        )}
      </Modal>
    </>
  )
}
