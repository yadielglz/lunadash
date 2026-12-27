import { useEffect, useState } from 'react'
import { dbCheckKiosk, dbGetSession, dbSignOut, supabase } from '../lib/supabase'
import { normalizeStoreId } from '../lib/storeIds'
import { KIOSK_ENROLLMENT_KEY } from '../lib/kiosk'
import { useUiStore } from '../store/uiStore'

/** Signs this screen out when the server no longer agrees with who it says it is. */
async function checkSession() {
  const { accessRole, storeId } = useUiStore.getState()
  if (!storeId) return
  const token = accessRole === 'display' ? window.localStorage.getItem(KIOSK_ENROLLMENT_KEY) : null
  if (token) await dbCheckKiosk(token)
  const session = await dbGetSession()
  const current = useUiStore.getState()
  if (!current.storeId || current.storeId !== storeId) return
  const allowed = session?.role === current.accessRole
    && (session.all_stores || session.store_ids.map(normalizeStoreId).includes(normalizeStoreId(storeId)))
  if (!allowed) current.clearStoreSession()
}

/** Returns false until a remembered sign-in has been checked, so no page loads data too early. */
export function useServerSession() {
  const [ready, setReady] = useState(() => !useUiStore.getState().storeId)

  useEffect(() => {
    // Offline is not signed out: keep the screen and check again when it is next opened.
    const check = () => checkSession().catch((error) => console.warn('Could not check sign-in', error))
    const onVisible = () => { if (document.visibilityState === 'visible') void check() }
    void check().then(() => setReady(true))
    document.addEventListener('visibilitychange', onVisible)

    const stopStore = useUiStore.subscribe((state, previous) => {
      if (previous.accessId && !state.accessId) dbSignOut().catch((error) => console.warn('Could not sign out on the server', error))
    })
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') useUiStore.getState().clearStoreSession()
    })
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      stopStore()
      data.subscription.unsubscribe()
    }
  }, [])

  return ready
}
