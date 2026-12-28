import type { CommissionSnapshot } from '../store/commissionSnapshotStore'

const RESULTS = ['commission', 'commissionOpportunity', 'accessories', 'revenue', 'vaf', 'voiceLines', 'bts'] as const

/** The newest board with results on it. A board that was only started, with every result at zero, is skipped. */
export function latestCommissionBoard(snapshots: CommissionSnapshot[], today: string) {
  const date = snapshots
    .filter((row) => row.snapshotDate <= today && RESULTS.some((key) => row[key] > 0))
    .reduce((latest, row) => (row.snapshotDate > latest ? row.snapshotDate : latest), '')
  return date ? { date, rows: snapshots.filter((row) => row.snapshotDate === date) } : null
}
