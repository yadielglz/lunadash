import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, Loader2, Monitor, ShieldCheck, Smartphone } from 'lucide-react'
import {
  dbCheckKiosk,
  dbCreateKioskEnrollment,
  dbGetStores,
  dbSignIn,
  dbSignOut,
  type PairingDisplay,
  type StoreAccessCode,
  type StoreSummary,
} from '../lib/supabase'
import { KIOSK_ENROLLMENT_KEY } from '../lib/kiosk'
import { AccessMode, accessRoleLabel, useUiStore } from '../store/uiStore'
import { normalizeAccessCode, normalizeStoreId } from '../lib/storeIds'
import { Button } from './ui/Button'
import { Input, Select } from './ui/Input'
import { APP_META } from '../config/appMeta'
import { LunaWirelessLogo } from './brand/LunaWirelessLogo'

const DEALER_PLACEHOLDERS = ['693D', 'Spartans']
const KIOSK_LOGIN_CODE = 'KIOSK'
const LOGIN_CONTROL_CLASS = 'text-[16px] sm:text-sm'

type PendingAccess = {
  access: StoreAccessCode
  stores: StoreSummary[]
}

function isValidLoginCode(value: string) {
  return /^[A-Z0-9_-]{2,20}$/i.test(value)
}

function LoginNotice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warning' | 'error' }) {
  const toneClass = tone === 'error'
    ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
    : tone === 'warning'
      ? 'border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]'
      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)]'

  return (
    <div className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${toneClass}`}>
      <AlertTriangle size={15} className="mt-0.5 flex-shrink-0" />
      <span>{children}</span>
    </div>
  )
}

export function StoreLaunchScreen() {
  const setAccessSession = useUiStore((s) => s.setAccessSession)
  const [dealerPlaceholder] = useState(() => DEALER_PLACEHOLDERS[Math.floor(Math.random() * DEALER_PLACEHOLDERS.length)])
  const [dealerCode, setDealerCode] = useState('')
  const [pin, setPin] = useState('')
  const [mode, setMode] = useState<'manager' | 'display'>('manager')
  const [pendingAccess, setPendingAccess] = useState<PendingAccess | null>(null)
  const [kioskEnrollment, setKioskEnrollment] = useState<PairingDisplay | null>(null)
  const [selectedStoreId, setSelectedStoreId] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const isKioskLogin = normalizeAccessCode(dealerCode) === KIOSK_LOGIN_CODE
  const limitedBrowserContext = typeof window !== 'undefined' && !window.isSecureContext
  const selectedStore = pendingAccess?.stores.find((store) => normalizeStoreId(store.store_id) === normalizeStoreId(selectedStoreId))
  const welcomeName = pendingAccess?.access.label || pendingAccess?.access.dealer_code || ''
  const welcomeStore = selectedStoreId === 'main'
    ? 'Main Dashboard'
    : selectedStore
      ? `${selectedStore.company_name || selectedStore.store_id}${selectedStore.store_number ? ` #${selectedStore.store_number}` : ''}`
      : selectedStoreId
  const heroSubtitle = pendingAccess
    ? [welcomeStore, accessRoleLabel(pendingAccess.access.role)].filter(Boolean).join(' · ')
    : 'Orlando Phoenix operations, performance, and team coverage in one place.'

  const completeKioskEnrollment = useCallback((enrollment: PairingDisplay) => {
    if (!enrollment.store_id || enrollment.status !== 'approved') return
    setAccessSession({
      id: enrollment.id,
      storeId: enrollment.store_id,
      role: 'display',
      dealerCode: KIOSK_LOGIN_CODE,
      label: enrollment.display_name || 'Kiosk Display',
      onboardedAt: enrollment.approved_at ?? new Date().toISOString(),
      mode: 'display',
    })
  }, [setAccessSession])

  const completeLogin = (access: StoreAccessCode, accessMode: AccessMode, storeId: string) => {
    setAccessSession({
      id: access.id,
      storeId: normalizeStoreId(storeId),
      role: access.role,
      dealerCode: access.dealer_code,
      label: access.label,
      onboardedAt: access.onboarded_at,
      mode: accessMode,
    })
  }

  useEffect(() => {
    const token = window.localStorage.getItem(KIOSK_ENROLLMENT_KEY)
    if (!token) return
    let cancelled = false
    dbCheckKiosk(token)
      .then((enrollment) => {
        if (cancelled || !enrollment) {
          if (!cancelled) window.localStorage.removeItem(KIOSK_ENROLLMENT_KEY)
          return
        }
        if (enrollment.status === 'approved') completeKioskEnrollment(enrollment)
        else if (enrollment.status === 'pending') {
          setDealerCode(KIOSK_LOGIN_CODE)
          setKioskEnrollment(enrollment)
        } else {
          window.localStorage.removeItem(KIOSK_ENROLLMENT_KEY)
        }
      })
      .catch(() => { if (!cancelled) setError('Could not reach the server. This display will pair again once it is back online.') })
    return () => {
      cancelled = true
    }
  }, [completeKioskEnrollment])

  useEffect(() => {
    if (!kioskEnrollment?.device_token) return
    let cancelled = false
    const checkEnrollment = async () => {
      try {
        const enrollment = await dbCheckKiosk(kioskEnrollment.device_token)
        if (cancelled || !enrollment) return
        if (enrollment.status === 'approved') {
          completeKioskEnrollment(enrollment)
          return
        }
        if (enrollment.status === 'rejected') {
          window.localStorage.removeItem(KIOSK_ENROLLMENT_KEY)
          setKioskEnrollment(null)
          setError('This kiosk enrollment was rejected. Start a new pairing session.')
          return
        }
        setKioskEnrollment(enrollment)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not check kiosk enrollment.')
      }
    }
    checkEnrollment()
    const id = window.setInterval(checkEnrollment, 5000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [completeKioskEnrollment, kioskEnrollment?.device_token])

  const login = async () => {
    const code = normalizeAccessCode(dealerCode)
    const cleanPin = pin.trim()
    if (!isValidLoginCode(code)) {
      setError('Use your store ID or username.')
      return
    }
    if (code !== KIOSK_LOGIN_CODE && !/^\d{4}$/.test(cleanPin)) {
      setError('PIN must be 4 digits.')
      return
    }

    setIsLoading(true)
    setError('')
    try {
      if (code === KIOSK_LOGIN_CODE) {
        const enrollment = await dbCreateKioskEnrollment('Kiosk browser')
        window.localStorage.setItem(KIOSK_ENROLLMENT_KEY, enrollment.device_token)
        setKioskEnrollment(enrollment)
        return
      }

      const result = await dbSignIn(code, cleanPin)
      if (result.status === 'locked') {
        setError(`Too many wrong PINs for this login. Try again in ${result.retry_minutes} minute${result.retry_minutes === 1 ? '' : 's'}.`)
        return
      }
      if (result.status === 'invalid') {
        setError('Login or PIN was not recognized.')
        return
      }
      const { access } = result

      if (access.role === 'admin' || access.role === 'district_manager') {
        let stores: StoreSummary[] = []
        try {
          stores = await dbGetStores()
        } catch {
          stores = []
        }
        const accessStoreId = normalizeStoreId(access.store_id)
        const fallbackStore = { store_id: accessStoreId, company_name: accessStoreId, store_number: '', slide_interval: 8 }
        const availableStores = (stores.length > 0 ? stores : [fallbackStore])
          .filter((store) => {
            const id = normalizeStoreId(store.store_id)
            return id && id !== 'main' && id !== 'ADMIN' && id !== 'ADMIN-ADMIN'
          })
        const storesWithAccessStore = accessStoreId && accessStoreId !== 'main' && !availableStores.some((store) => normalizeStoreId(store.store_id) === accessStoreId)
          ? [fallbackStore, ...availableStores]
          : availableStores
        setPendingAccess({ access, stores: storesWithAccessStore })
        setSelectedStoreId(accessStoreId === 'main' ? storesWithAccessStore[0]?.store_id ?? '' : accessStoreId)
        return
      }

      if (access.role === 'display') {
        completeLogin(access, 'display', access.store_id)
        return
      }

      const accessStoreId = normalizeStoreId(access.store_id)
      const assignedStoreIds = Array.from(new Set((access.assigned_store_ids?.length ? access.assigned_store_ids : [accessStoreId]).map(normalizeStoreId).filter(Boolean)))
      let configuredStores: StoreSummary[] = []
      if (assignedStoreIds.length > 1) {
        try {
          configuredStores = await dbGetStores()
        } catch {
          configuredStores = []
        }
      }
      const storesById = new Map(configuredStores.map((store) => [normalizeStoreId(store.store_id), store]))
      const assignedStores = assignedStoreIds.map((id) => (
        storesById.get(id) ?? { store_id: id, company_name: id, store_number: '', slide_interval: 8 }
      ))
      setPendingAccess({
        access,
        stores: assignedStores.length > 0
          ? assignedStores
          : [{ store_id: accessStoreId, company_name: access.label || accessStoreId, store_number: '', slide_interval: 8 }],
      })
      setSelectedStoreId(assignedStores[0]?.store_id ?? accessStoreId)
      setMode('manager')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not validate access.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="grid h-full w-full bg-[var(--surface)] text-[var(--text)] lg:grid-cols-[minmax(20rem,0.8fr)_minmax(0,1.2fr)]">
      <aside className="hidden flex-col justify-between bg-[var(--rail)] p-10 lg:flex xl:p-14">
        <LunaWirelessLogo tone="dark-surface" className="h-40 w-40 xl:h-48 xl:w-48" />
        <div>
          <p className="font-display text-4xl font-bold text-white">LunaDash</p>
          <p className="mt-2 max-w-xs text-base text-[var(--rail-text)]">Schedule, checklist and results for every Luna Wireless store.</p>
        </div>
      </aside>

      <main className="flex min-h-0 overflow-y-auto">
        <section className="m-auto w-full max-w-[26rem] px-5 py-8">
          <LunaWirelessLogo className="mb-8 h-20 w-20 lg:hidden" />
          <div>
            <div className="mb-5">
              <h1 className="text-3xl font-bold text-[var(--text)]">
                {kioskEnrollment ? 'Pair display' : pendingAccess ? `Welcome, ${welcomeName || 'Store'}` : 'Sign in'}
              </h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {kioskEnrollment
                  ? 'Admin approval is required before this screen opens.'
                  : pendingAccess
                    ? heroSubtitle || 'Choose workspace'
                    : 'Use your store login and 4-digit PIN.'}
              </p>
            </div>

            <div className="space-y-4">
              {limitedBrowserContext && (
                <LoginNotice tone="warning">
                  Network dev mode is running over plain HTTP. Some browser features may need HTTPS or localhost.
                </LoginNotice>
              )}

              {kioskEnrollment ? (
                <>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-solid)] px-4 py-4 text-center shadow-sm">
                    <p className="text-sm font-semibold text-[var(--text)]">Approval code</p>
                    <div className="mt-4 rounded-md border border-accent/35 bg-accent/10 px-4 py-5 font-display text-4xl font-bold tabular-nums tracking-[0.08em] text-[var(--accent)]">
                      {kioskEnrollment.pairing_code}
                    </div>
                    <div className="mt-3 flex items-center justify-center gap-2 text-xs text-[var(--text-tertiary)]">
                      <Loader2 size={13} className="animate-spin" />
                      Waiting for approval
                    </div>
                  </div>

                  {error && <LoginNotice tone="error">{error}</LoginNotice>}

                  <Button
                    className="w-full"
                    variant="ghost"
                    onClick={() => {
                      window.localStorage.removeItem(KIOSK_ENROLLMENT_KEY)
                      setKioskEnrollment(null)
                      setDealerCode('')
                      setError('')
                    }}
                  >
                    Cancel pairing
                  </Button>
                </>
              ) : pendingAccess ? (
                <>
                  <Select
                    label="Store"
                    className={LOGIN_CONTROL_CLASS}
                    value={selectedStoreId}
                    onChange={(event: React.ChangeEvent<HTMLSelectElement>) => setSelectedStoreId(event.target.value)}
                  >
                    {pendingAccess.stores.map((store) => {
                      const storeName = store.company_name || store.store_id
                      const storeNumber = store.store_number ? ` #${store.store_number}` : ''
                      return (
                        <option key={store.store_id} value={store.store_id}>
                          {storeName}{storeNumber} - {store.store_id}
                        </option>
                      )
                    })}
                  </Select>

                  {pendingAccess.access.role !== 'admin' && pendingAccess.access.role !== 'display' && selectedStoreId !== 'main' && (
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { id: 'manager', label: 'Manage', icon: <Smartphone size={14} /> },
                        { id: 'display', label: 'Display', icon: <Monitor size={14} /> },
                      ] as const).map((choice) => (
                        <button
                          key={choice.id}
                          type="button"
                          onClick={() => setMode(choice.id)}
                          className={`flex h-11 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors ${
                            mode === choice.id
                              ? 'border-[var(--accent)] bg-accent/[0.12] text-[var(--accent)]'
                              : 'border-[var(--border)] bg-[var(--surface-solid)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                          }`}
                        >
                          {choice.icon}
                          {choice.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {error && <LoginNotice tone="error">{error}</LoginNotice>}

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      variant="ghost"
                      onClick={() => {
                        dbSignOut().catch(() => undefined)
                        setPendingAccess(null)
                        setSelectedStoreId('')
                        setPin('')
                        setError('')
                      }}
                    >
                      Back
                    </Button>
                    <Button
                      variant="primary"
                      icon={<ShieldCheck size={14} />}
                      disabled={!selectedStoreId}
                      onClick={() => {
                        const accessMode: AccessMode = pendingAccess.access.role === 'admin'
                          ? 'admin'
                          : pendingAccess.access.role === 'display'
                            ? 'display'
                            : mode
                        completeLogin(pendingAccess.access, accessMode, selectedStoreId)
                      }}
                    >
                      Open
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Input
                    label="Store ID or username"
                    autoCapitalize="characters"
                    autoComplete="username"
                    autoCorrect="off"
                    className={LOGIN_CONTROL_CLASS}
                    enterKeyHint={isKioskLogin ? 'go' : 'next'}
                    maxLength={20}
                    spellCheck={false}
                    value={dealerCode}
                    onChange={(e) => {
                      setDealerCode(normalizeAccessCode(e.target.value))
                      setError('')
                    }}
                    onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter' && isKioskLogin) login() }}
                    placeholder={dealerPlaceholder}
                  />
                  {!isKioskLogin && (
                    <Input
                      label="PIN"
                      type="password"
                      autoComplete="current-password"
                      className={LOGIN_CONTROL_CLASS}
                      enterKeyHint="go"
                      inputMode="numeric"
                      maxLength={4}
                      pattern="[0-9]*"
                      value={pin}
                      onChange={(e) => {
                        setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                        setError('')
                      }}
                      onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter') login() }}
                      placeholder="4-digit PIN"
                    />
                  )}

                  {error && <LoginNotice tone="error">{error}</LoginNotice>}

                  <Button
                    className="w-full"
                    variant="primary"
                    size="lg"
                    loading={isLoading}
                    onClick={login}
                    disabled={!isValidLoginCode(dealerCode) || (!isKioskLogin && pin.length !== 4)}
                  >
                    Sign in
                  </Button>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="ghost"
                      icon={<Monitor size={14} />}
                      onClick={() => {
                        setDealerCode(KIOSK_LOGIN_CODE)
                        setPin('')
                        setError('')
                      }}
                    >
                      Pair a display
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setDealerCode('')
                        setPin('')
                        setError('')
                      }}
                    >
                      Clear
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>

          <p className="mt-10 text-xs text-[var(--text-secondary)]">
            Version {APP_META.version}{limitedBrowserContext ? ', local network' : ''}. {APP_META.copyright}
          </p>
        </section>
      </main>
    </div>
  )
}
