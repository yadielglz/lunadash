import { invokeFunction } from './supabase'

export type PerformanceSheetUpdate = {
  storeCode: string
  traffic?: number
  netRevenue?: number
  accessoryRevenue?: number
  vl?: number
  bts?: number
  hsi?: number
  updates?: Partial<Record<'traffic' | 'netRevenue' | 'accessoryRevenue' | 'vl' | 'bts' | 'hsi', number>>
}

export async function updatePerformanceSheet({ updates, ...payload }: PerformanceSheetUpdate) {
  // Values go at the top level; explicit ones win over the grouped `updates`.
  return invokeFunction<{ message: string; storeCode: string; updatedRange?: string }>(
    'update-performance-sheet',
    { ...updates, ...payload },
    'Could not update performance sheet',
  )
}
