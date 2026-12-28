import { toPng } from 'html-to-image'

export const EOD_IMAGE_WIDTH = 540
const PIXEL_RATIO = 3

export interface EodImage {
  dataUrl: string
  file: File
}

/** Shortens money for tight columns. Rounds toward zero so a result is never overstated. */
export function compactMoney(value: number) {
  const sign = value < 0 ? '-' : ''
  const amount = Math.abs(value)
  if (amount >= 1_000_000) return `${sign}$${(Math.floor(amount / 10_000) / 100).toFixed(2)}M`
  if (amount >= 1_000) return `${sign}$${(Math.floor(amount / 100) / 10).toFixed(1)}K`
  return `${sign}$${Math.floor(amount)}`
}

/** "$12,000 to go", "$5,200 over goal", or nothing to compare when no goal is set. */
export function goalGap(value: number, goal: number, format: (value: number) => string) {
  if (goal <= 0) return 'No goal set'
  if (value < goal) return `${format(Math.ceil(goal - value))} to go`
  const over = Math.floor(value - goal)
  return over > 0 ? `${format(over)} over goal` : 'Goal met'
}

/** Same size and sharpness from every device, so a desktop image reads as well as a phone one. */
export async function renderEodImage(node: HTMLElement, fileName: string): Promise<EodImage> {
  await document.fonts?.ready
  const dataUrl = await toPng(node, {
    cacheBust: true,
    width: EOD_IMAGE_WIDTH,
    height: node.offsetHeight,
    pixelRatio: PIXEL_RATIO,
    backgroundColor: '#ffffff',
  })
  const blob = await (await fetch(dataUrl)).blob()
  return { dataUrl, file: new File([blob], fileName, { type: 'image/png' }) }
}
