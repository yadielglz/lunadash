export const VOICE_PLAN_CATEGORIES = ['consumer', '55-plus', 'military-first-responder'] as const

export type VoicePlanCategory = typeof VOICE_PLAN_CATEGORIES[number]

export type VoicePlan = {
  id: string
  name: string
  category: VoicePlanCategory
  eligibility?: string
  supportedLineCounts: number[]
  pricingByLineCount: Record<number, number>
  taxesIncluded?: boolean | null
  active: boolean
  notes?: string[]
  addALineMrc?: number
  /** No longer sold as a new plan, but existing accounts can still add lines. */
  addALineOnly?: boolean
}

export type VoicePlanPricingVersion = {
  id: string
  planId: string
  effectiveFrom: string
  effectiveTo?: string | null
  pricingByLineCount: Record<number, number>
}

export const VOICE_PLAN_CATEGORY_LABELS: Record<VoicePlanCategory, string> = {
  consumer: 'Consumer',
  '55-plus': '55+',
  'military-first-responder': 'Military & First Responders',
}

const ADD_A_LINE_ONLY = new Set([
  'experience-more', 'experience-beyond',
  'experience-more-55-plus', 'experience-beyond-55-plus',
  'experience-more-military-savings', 'experience-beyond-military-savings',
])

function plan(
  id: string,
  name: string,
  category: VoicePlanCategory,
  pricingByLineCount: Record<number, number>,
  eligibility?: string,
  notes?: string[],
  addALineMrc?: number,
): VoicePlan {
  return {
    id,
    name,
    category,
    eligibility,
    supportedLineCounts: Object.keys(pricingByLineCount).map(Number).sort((a, b) => a - b),
    pricingByLineCount,
    taxesIncluded: null,
    active: true,
    notes,
    addALineMrc,
    addALineOnly: ADD_A_LINE_ONLY.has(id),
  }
}

// T-Mix, on sale since November 2026. Checked December 28, 2026.
// Like every price here, these are before AutoPay, taxes and fees.
const T_MIX_NOTE = ['Price before AutoPay, which takes $10 off each line.']
const FIRST_RESPONDER_NOTE = [...T_MIX_NOTE, 'First responders may be priced differently. Confirm before quoting.']
const MILITARY = 'Qualified military or first-responder customer'

export const VOICE_PLANS: readonly VoicePlan[] = [
  plan('t-mix-saver', 'T-Mix Saver', 'consumer', { 1: 55, 2: 100 }, undefined, T_MIX_NOTE, 45),
  plan('t-mix-standard', 'T-Mix Standard', 'consumer', { 1: 65, 2: 105, 3: 130, 4: 155, 5: 180, 6: 205 }, undefined, T_MIX_NOTE, 25),
  plan('t-mix-more', 'T-Mix More', 'consumer', { 1: 85, 2: 150, 3: 185, 4: 220, 5: 255, 6: 290, 7: 325, 8: 360 }, undefined, T_MIX_NOTE, 35),
  plan('t-mix-loaded', 'T-Mix Loaded', 'consumer', { 1: 105, 2: 180, 3: 230, 4: 280, 5: 330, 6: 380, 7: 430, 8: 480 }, undefined, T_MIX_NOTE, 50),
  plan('t-mix-saver-55-plus', 'T-Mix Saver 55+', '55-plus', { 1: 40, 2: 80 }, 'Qualified 55+ customer', T_MIX_NOTE, 40),
  plan('t-mix-standard-55-plus', 'T-Mix Standard 55+', '55-plus', { 1: 60, 2: 95 }, 'Qualified 55+ customer', T_MIX_NOTE, 35),
  plan('t-mix-more-55-plus', 'T-Mix More 55+', '55-plus', { 1: 75, 2: 140 }, 'Qualified 55+ customer', T_MIX_NOTE, 65),
  plan('t-mix-loaded-55-plus', 'T-Mix Loaded 55+', '55-plus', { 1: 95, 2: 170 }, 'Qualified 55+ customer', T_MIX_NOTE, 75),
  plan('t-mix-standard-military', 'T-Mix Standard w/Military Savings', 'military-first-responder', { 1: 55, 2: 90, 3: 115, 4: 140, 5: 165, 6: 190 }, MILITARY, FIRST_RESPONDER_NOTE, 25),
  plan('t-mix-more-military', 'T-Mix More w/Military Savings', 'military-first-responder', { 1: 70, 2: 125, 3: 160, 4: 195, 5: 230 }, MILITARY, FIRST_RESPONDER_NOTE, 35),
  plan('t-mix-loaded-military', 'T-Mix Loaded w/Military Savings', 'military-first-responder', { 1: 90, 2: 150, 3: 195, 4: 240, 5: 285 }, MILITARY, FIRST_RESPONDER_NOTE, 45),
  plan('essentials-savers', 'Essentials Savers', 'consumer', { 1: 55, 2: 90 }, undefined, undefined, 35),
  plan('essentials', 'Essentials', 'consumer', { 3: 120 }, undefined, ['Currently available for the provided 3-line configuration.'], 25),
  plan('essentials-4x100-offer', 'Essentials 4x100 Offer', 'consumer', { 4: 120, 5: 150, 6: 180 }, undefined, undefined, 30),
  plan('experience-more', 'Experience More', 'consumer', { 1: 90, 2: 150, 3: 185, 4: 220, 5: 255, 6: 290, 7: 325, 8: 360 }, undefined, undefined, 35),
  plan('better-value', 'Better Value', 'consumer', { 3: 155, 4: 190, 5: 225, 6: 260, 7: 295, 8: 330 }, undefined, undefined, 35),
  plan('experience-beyond', 'Experience Beyond', 'consumer', { 1: 105, 2: 180, 3: 230, 4: 280, 5: 330, 6: 380, 7: 430, 8: 480 }, undefined, undefined, 50),
  plan('essentials-choice-55', 'Essentials Choice 55', '55-plus', { 1: 50, 2: 70 }, 'Qualified 55+ customer', undefined, 20),
  plan('experience-more-55-plus', 'Experience More 55+', '55-plus', { 1: 75, 2: 110 }, 'Qualified 55+ customer', undefined, 35),
  plan('experience-beyond-55-plus', 'Experience Beyond 55+', '55-plus', { 1: 90, 2: 140 }, 'Qualified 55+ customer', undefined, 50),
  plan('essentials-military', 'Essentials Military', 'military-first-responder', { 1: 50, 2: 90, 3: 105, 4: 120, 5: 135, 6: 150 }, 'Qualified military or first-responder customer', undefined, 15),
  plan('experience-more-military-savings', 'Experience More w/Military Savings', 'military-first-responder', { 1: 75, 2: 110, 3: 135, 4: 160, 5: 185, 6: 210, 7: 245, 8: 280 }, 'Qualified military or first-responder customer', undefined, 25),
  plan('experience-beyond-military-savings', 'Experience Beyond w/Military Savings', 'military-first-responder', { 1: 90, 2: 140, 3: 180, 4: 220, 5: 260, 6: 300, 7: 350, 8: 400 }, 'Qualified military or first-responder customer', undefined, 40),
]

export function getVoicePlanById(planId: string): VoicePlan {
  const found = VOICE_PLANS.find((item) => item.id === planId && item.active)
  if (!found) throw new Error(`Unknown or inactive voice plan: ${planId}`)
  return found
}

/** Pass the plan already on a saved sale so editing an older sale still shows it. */
export function getAvailablePlans(category: VoicePlanCategory, saleType: string, savedPlanId?: string): VoicePlan[] {
  return VOICE_PLANS.filter((item) => (
    item.active
    && item.category === category
    && (saleType === 'add-a-line' || !item.addALineOnly || item.id === savedPlanId)
  ))
}

export function getSupportedLineCounts(planId: string): number[] {
  return [...getVoicePlanById(planId).supportedLineCounts]
}
