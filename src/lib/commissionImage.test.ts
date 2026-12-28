import { describe, expect, it } from 'vitest'
import type { CommissionSnapshot } from '../store/commissionSnapshotStore'
import { latestCommissionBoard } from './commissionImage'

const row = (id: string, snapshotDate: string, commission: number) => ({
  id, snapshotDate, commission, employeeName: id, commissionOpportunity: 0, accessories: 0, accessoryGoal: 500, revenue: 0, revenueGoal: 0,
  vaf: 0, vafGoal: 0, voiceLines: 0, voiceLinesGoal: 0, bts: 0, btsGoal: 0, notes: '', sortOrder: 0, updatedAt: '', createdAt: '',
}) satisfies CommissionSnapshot

describe('latestCommissionBoard', () => {
  it('uses the newest board with results, keeping reps who are at zero', () => {
    const board = latestCommissionBoard([row('a', '2026-12-26', 10), row('b', '2026-12-27', 20), row('c', '2026-12-27', 0), row('d', '2026-12-28', 0)], '2026-12-28')
    expect(board?.date).toBe('2026-12-27')
    expect(board?.rows.map((item) => item.id)).toEqual(['b', 'c'])
  })
  it('ignores future dates and empty stores', () => {
    expect(latestCommissionBoard([row('a', '2026-12-30', 10)], '2026-12-28')).toBeNull()
    expect(latestCommissionBoard([], '2026-12-28')).toBeNull()
  })
})
