import { describe, expect, it } from 'vitest'
import type { StoreAccessCode } from './supabase'
import { groupUsers, lastUsedLabel } from './loginUsers'

const user = (id: string, patch: Partial<StoreAccessCode>): StoreAccessCode => ({
  id, dealer_code: id.toUpperCase(), store_id: '693D', role: 'manager', label: id, is_active: true, created_at: '', last_used_at: null, onboarded_at: null, ...patch,
})
const name = (id: string) => (id === '693D' ? 'Champions Gate' : id)

describe('groupUsers', () => {
  it('groups by role, with logins that are off at the end', () => {
    const groups = groupUsers([user('zed', {}), user('amy', { is_active: false }), user('bo', {}), user('ad', { role: 'admin' })], '', name)
    expect(groups.map((group) => [group.role, group.users.map((item) => item.id)])).toEqual([['admin', ['ad']], ['manager', ['bo', 'zed', 'amy']]])
  })
  it('finds people by login and by the stores they can open', () => {
    const users = [user('bo', {}), user('zed', { store_id: '5733', assigned_store_ids: ['5733', '892E'] })]
    expect(groupUsers(users, 'champions', name)[0].users.map((item) => item.id)).toEqual(['bo'])
    expect(groupUsers(users, 'zed 892e', name)[0].users.map((item) => item.id)).toEqual(['zed'])
    expect(groupUsers(users, 'nobody', name)).toEqual([])
  })
})

describe('lastUsedLabel', () => {
  it('counts calendar days', () => {
    const now = new Date(2026, 11, 28, 1)
    expect(lastUsedLabel(null, now)).toBe('Never used')
    expect(lastUsedLabel(new Date(2026, 11, 28, 0, 5).toISOString(), now)).toBe('Today')
    expect(lastUsedLabel(new Date(2026, 11, 27, 23).toISOString(), now)).toBe('Yesterday')
    expect(lastUsedLabel(new Date(2026, 11, 25).toISOString(), now)).toBe('3 days ago')
    expect(lastUsedLabel(new Date(2025, 6, 21).toISOString(), now)).toBe('Jul 21, 2025')
  })
})
