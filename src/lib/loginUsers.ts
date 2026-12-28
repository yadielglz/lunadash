import type { AccessRole } from '../store/uiStore'
import type { StoreAccessCode } from './supabase'

export const USER_ROLES: { role: AccessRole; label: string; plural: string; access: string }[] = [
  { role: 'admin', label: 'Admin', plural: 'Admins', access: 'Every store, plus all users and settings.' },
  { role: 'district_manager', label: 'District manager', plural: 'District managers', access: 'Every store, plus logins for store teams.' },
  { role: 'manager', label: 'Manager', plural: 'Managers', access: 'Runs the stores checked below.' },
  { role: 'employee', label: 'Store access', plural: 'Store access', access: 'Everyday store pages, without manager tools.' },
  { role: 'display', label: 'Display', plural: 'Displays', access: 'For a store screen.' },
]

export function seesEveryStore(role: AccessRole) {
  return role === 'admin' || role === 'district_manager'
}

/** Search matches the name, the login, and the names and numbers of the stores. */
export function groupUsers(users: StoreAccessCode[], query: string, storeName: (id: string) => string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const found = users.filter((user) => {
    const stores = [user.store_id, ...(user.assigned_store_ids ?? [])]
    const text = [user.label, user.dealer_code, ...stores, ...stores.map(storeName)].join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
  return USER_ROLES
    .map((group) => ({
      ...group,
      users: found
        .filter((user) => user.role === group.role)
        .sort((a, b) => Number(b.is_active) - Number(a.is_active) || (a.label || a.dealer_code).localeCompare(b.label || b.dealer_code)),
    }))
    .filter((group) => group.users.length > 0)
}

export function lastUsedLabel(value: string | null, now = new Date()) {
  if (!value) return 'Never used'
  const used = new Date(value)
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(used)) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return used.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(used.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
}
