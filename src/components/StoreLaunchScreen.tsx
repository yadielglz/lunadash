import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, Building2, KeyRound, Loader2, LockKeyhole, Monitor, ShieldCheck, Smartphone, Store, Tag, Wifi } from 'lucide-react'
import {
  dbAuthenticateAccess,
  dbCreateKioskEnrollment,
  dbGetKioskEnrollmentByToken,
  dbGetStores,
  dbTouchKioskEnrollment,
  type KioskEnrollment,
  type StoreAccessCode,
  type StoreSummary,
} from '../lib/supabase'
import { setManagerSession, signInManager } from '../lib/managerSession'
import { hashPin } from '../store/lockStore'
import { AccessMode, accessRoleLabel, useUiStore } from '../store/uiStore'
import { normalizeAccessCode, normalizeStoreId } from '../lib/storeIds'
import { Button } from './ui/Button'
import { Input, Select } from './ui/Input'
import { APP_META } from '../config/appMeta'
import { LunaWirelessLogo } from './brand/LunaWirelessLogo'

const DEALER_PLACEHOLDERS = ['693D', 'admin', 'Spartans']
const KIOSK_LOGIN_CODE = 'KIOSK'
const KIOSK_ENROLLMENT_KEY = 'luna-kiosk-enrollment-token'
const LOGIN_CONTROL_CLASS = 'text-[16px] sm:text-sm'

type PendingAccess = {
  access: StoreAccessCode
  stores: StoreSummary[]
  sessionToken?: string
}

function isValidLoginCode(value: string) {
  return /^[A-Z0-9_-]{2,20}$/i.test(value) || value.trim().toLowerCase() === 'admin'
}

function AccessStat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase text-[var(--text-tertiary)]">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-sm font-semibold text-[var(--text)]">{value}</div>
    </div>
  )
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
  const [setupOpen, setSetupOpen] = useState(false)
  const [setupCode, setSetupCode] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [mode, setMode] = useState<'manager' | 'display'>('manager')
  const [pendingAccess, setPendingAccess] = useState<PendingAccess | null>(null)
  const [kioskEnrollment, setKioskEnrollment] = useState<KioskEnrollment | null>(null)
  const [selectedStoreId, setSelectedStoreId] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const compactLogin = Boolean(pendingAccess || kioskEnrollment)
  const isKioskLogin = normalizeAccessCode(dealerCode) === KIOSK_LOGIN_CODE
  const limitedBrowserContext = typeof window !== 'undefined' && !window.isSecureContext
  const selectedStore = pendingAccess?.stores.find((store) => normalizeStoreId(store.store_id) === normalizeStoreId(selectedStoreId))
  const welcomeName = pendingAccess?.access.label || pendingAccess?.access.dealer_code || ''
  const welcomeStore = selectedStoreId === 'main'
    ? 'Main Dashboard'
    : selectedStore
      ? `${selectedStore.company_name || selectedStore.store_id}${selectedStore.store_number ? ` #${selectedStore.store_number}` : ''}`
      : selectedStoreId
  const heroTitle = kioskEnrollment
    ? 'Welcome, kiosk display.'
    : pendingAccess
      ? `Welcome, ${welcomeName || welcomeStore || 'Store'}.`
      : 'Run the floor with confidence.'
  const heroSubtitle = pendingAccess
    ? [welcomeStore, accessRoleLabel(pendingAccess.access.role)].filter(Boolean).join(' · ')
    : 'Orlando Phoenix operations, performance, and team coverage in one place.'

  const completeKioskEnrollment = useCallback((enrollment: KioskEnrollment) => {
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
    dbGetKioskEnrollmentByToken(token)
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
      .catch(() => window.localStorage.removeItem(KIOSK_ENROLLMENT_KEY))
    return () => {
      cancelled = true
    }
  }, [completeKioskEnrollment])

  useEffect(() => {
    if (!kioskEnrollment?.device_token) return
    let cancelled = false
    const checkEnrollment = async () => {
      try {
        await dbTouchKioskEnrollment(kioskEnrollment.device_token)
        const enrollment = await dbGetKioskEnrollmentByToken(kioskEnrollment.device_token)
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
      setError('Use the store ID or admin login.')
      return
    }
    if (code !== KIOSK_LOGIN_CODE && !/^(\d{4}|\d{6})$/.test(cleanPin)) {
      setError('Enter your four- or six-digit PIN.')
      return
    }
    if (setupOpen && (!/^[0-9a-f]{32}$/.test(setupCode.trim().toLowerCase()) || !/^\d{6}$/.test(cleanPin) || cleanPin !== confirmPin)) {
      setError('Enter your setup code and confirm your new six-digit PIN.')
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

      const manager = await signInManager(code, cleanPin, setupOpen ? setupCode.trim().toLowerCase() : undefined)
      if (manager.status === 'setup_required') {
        setSetupOpen(true)
        setPin('')
        return
      }
      if (manager.status === 'limited') {
        setError('Too many manager PIN attempts. Try again later.')
        return
      }
      const authenticatedManager = manager.status === 'authenticated' ? manager : null
      const access = authenticatedManager?.access
        ?? (manager.status === 'legacy' && !setupOpen && cleanPin.length === 4
          ? await dbAuthenticateAccess(code, await hashPin(cleanPin))
          : null)
      if (!access) {
        setError('Login or PIN was not recognized.')
        return
      }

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
        setPendingAccess({ access, stores: storesWithAccessStore, sessionToken: authenticatedManager?.session_token })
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
        sessionToken: authenticatedManager?.session_token,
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
    <div className="relative flex h-full w-full items-center justify-center overflow-y-auto bg-[var(--bg)] p-3 sm:p-6 text-[var(--text)]">
      <main className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-modal)] lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)]">
        <section className="hidden min-h-[580px] flex-col justify-between border-r border-[var(--border)] bg-[var(--surface-2)] p-8 lg:flex">
          <div>
            <div className="flex justify-center pt-4">
              <LunaWirelessLogo className="h-24 w-64" />
            </div>
            <div className="mx-auto mt-10 max-w-lg text-center">
              <div className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                <LockKeyhole size={12} />
                Store Operations Access
              </div>
              <h1 className="mt-5 text-3xl font-bold leading-tight tracking-tight text-[var(--text)]">
                {heroTitle}
              </h1>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
                {heroSubtitle}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <AccessStat icon={<Tag size={13} />} label="Version" value={APP_META.version} />
            <AccessStat icon={<Wifi size={13} />} label="Status" value={limitedBrowserContext ? 'LAN dev' : 'Secure'} />
            <AccessStat icon={<Building2 size={13} />} label="Build" value={APP_META.build} />
          </div>
        </section>

        <section className={`flex min-h-0 flex-col bg-[var(--surface)] ${compactLogin ? 'lg:min-h-[520px]' : 'lg:min-h-[580px]'}`}>
          <div className="border-b border-[var(--border)] px-5 py-5 sm:px-7 lg:hidden">
            <div className="flex justify-center">
              <LunaWirelessLogo className="h-16 w-48" />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-7">
            <div className="mb-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-[var(--accent)]/14 text-[var(--accent)]">
                {kioskEnrollment ? <Monitor size={19} /> : pendingAccess ? <Store size={19} /> : <KeyRound size={19} />}
              </div>
              <h2 className="mt-4 text-2xl font-semibold tracking-normal text-[var(--text)]">
                {kioskEnrollment ? 'Pair display' : pendingAccess ? `Welcome, ${welcomeName || 'Store'}` : 'Sign in'}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {kioskEnrollment
                  ? 'Admin approval is required before this screen opens.'
                  : pendingAccess
                    ? heroSubtitle || 'Choose workspace'
                    : 'Use your assigned login and PIN.'}
              </p>
            </div>

            <div className="space-y-4">
              {limitedBrowserContext && (
                <LoginNotice tone="warning">
                  Network dev mode is running over plain HTTP. Login uses compatibility hashing, but some browser features may need HTTPS or localhost.
                </LoginNotice>
              )}

              {kioskEnrollment ? (
                <>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-solid)] px-4 py-4 text-center shadow-sm">
                    <p className="text-sm font-semibold text-[var(--text)]">Approval code</p>
                    <div className="mt-4 rounded-md border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-4 py-5 text-4xl font-black tracking-[0.22em] text-[var(--accent)]">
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
                    Cancel Pairing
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
                              ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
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
                        if (pendingAccess.sessionToken) setManagerSession(pendingAccess.access.id, pendingAccess.sessionToken)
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
                    label="Store ID / User"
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
                    <>
                      {setupOpen && (
                        <Input label="One-time setup code" aria-label="One-time setup code" type="password"
                          autoComplete="off" value={setupCode} onChange={(event) => setSetupCode(event.target.value)} />
                      )}
                      <Input
                        label={setupOpen ? 'New six-digit PIN' : 'PIN'}
                        aria-label={setupOpen ? 'New six-digit PIN' : 'PIN'}
                        type="password"
                        autoComplete={setupOpen ? 'new-password' : 'current-password'}
                        className={LOGIN_CONTROL_CLASS}
                        enterKeyHint="go"
                        inputMode="numeric"
                        maxLength={6}
                        pattern="[0-9]*"
                        value={pin}
                        onChange={(e) => {
                          setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                          setError('')
                        }}
                        onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter' && !setupOpen) void login() }}
                      />
                      {setupOpen && (
                        <Input label="Confirm new PIN" aria-label="Confirm new PIN" type="password" maxLength={6}
                          inputMode="numeric" autoComplete="new-password" value={confirmPin}
                          onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                          onKeyDown={(event) => { if (event.key === 'Enter') void login() }} />
                      )}
                      <Button size="sm" variant="ghost" onClick={() => {
                        setSetupOpen(!setupOpen)
                        setPin('')
                        setConfirmPin('')
                        setSetupCode('')
                        setError('')
                      }}>{setupOpen ? 'Back to PIN sign-in' : 'Set up or reset manager PIN'}</Button>
                    </>
                  )}

                  {error && <LoginNotice tone="error">{error}</LoginNotice>}

                  <Button
                    className="w-full"
                    variant="primary"
                    icon={<ShieldCheck size={14} />}
                    loading={isLoading}
                    onClick={login}
                    disabled={!isValidLoginCode(dealerCode) || (!isKioskLogin && (setupOpen ? pin.length !== 6 || !setupCode || pin !== confirmPin : pin.length !== 4 && pin.length !== 6))}
                  >
                    {setupOpen ? 'Set PIN and continue' : 'Continue'}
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
                      Pair Display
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

          <div className="border-t border-[var(--border)] px-5 py-3 text-center sm:px-7">
            <p className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">{APP_META.copyright}</p>
          </div>
        </section>
      </main>
    </div>
  )
}
