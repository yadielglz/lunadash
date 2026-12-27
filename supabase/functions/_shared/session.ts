import { createClient } from 'npm:@supabase/supabase-js@2'

type Session = { role: string; all_stores: boolean; store_ids: string[] }

export const MANAGER_ROLES = ['admin', 'district_manager', 'manager']
export const STAFF_ROLES = [...MANAGER_ROLES, 'employee']

/** Supabase's current keys come as JSON; the older single-key variable is being retired. */
export function projectKey(current: string, legacy: string): string | undefined {
  try {
    const key = JSON.parse(Deno.env.get(current) ?? '{}').default
    if (key) return key
  } catch {
    // Not JSON: use the older key.
  }
  return Deno.env.get(legacy)
}

/**
 * Who is calling, according to the database. The caller's own token is passed
 * on, so nothing in the request body can change the answer.
 */
export async function requireSession(request: Request, roles: string[], storeCode?: string): Promise<Session> {
  const url = Deno.env.get('SUPABASE_URL')
  const key = projectKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
  if (!url || !key) throw new Error('Sign-in checks are not configured on the server.')
  const authorization = request.headers.get('Authorization') ?? ''
  const client = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authorization } },
  })
  const { data, error } = await client.rpc('luna_session')
  const session = data as Session | null
  if (error || !session) throw new Error('Your sign-in has ended. Sign in again.')
  if (!roles.includes(session.role)) throw new Error('Your login does not have access to this.')
  if (storeCode && !session.all_stores && !session.store_ids.some((id) => id.toUpperCase() === storeCode.toUpperCase())) {
    throw new Error(`Your login is not assigned to store ${storeCode}.`)
  }
  return session
}
