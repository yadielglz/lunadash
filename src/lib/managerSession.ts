import { supabase, type StoreAccessCode } from './supabase'

const SESSION_KEY = 'lunadash-manager-session'

type ManagerLogin =
  | { status: 'authenticated'; session_token: string; access: StoreAccessCode }
  | { status: 'legacy' | 'invalid' | 'limited' | 'setup_required' }

export async function signInManager(login: string, pin: string, setupCode?: string): Promise<ManagerLogin> {
  const { data, error } = await supabase.rpc('lunadash_manager_login', {
    p_login: login,
    p_pin: pin,
    ...(setupCode ? { p_setup_code: setupCode } : {}),
  })
  if (error?.code === 'PGRST202' && !setupCode) return { status: 'legacy' }
  if (error) throw new Error('Could not verify the manager PIN. Try again.')
  return data as ManagerLogin
}

export function setManagerSession(accessId: string, token: string) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ accessId, token }))
}

function readManagerSession(): { accessId: string; token: string } | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function getManagerToken(accessId: string) {
  const session = readManagerSession()
  return session?.accessId === accessId ? session.token : null
}

export function clearManagerSession(accessId: string) {
  const token = getManagerToken(accessId)
  if (!token) return
  sessionStorage.removeItem(SESSION_KEY)
  void supabase.rpc('lunadash_manager_logout', { p_token: token }).then(() => {})
}
