import { forwardRef, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, Copy, Download, Share } from 'lucide-react'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { paceColor, paceTextColor } from '../../../lib/pace'
import { dealerInfoForRow } from '../../../lib/dealers'
import { formatDollars, formatNumber, formatPercent, type PerformanceRow } from '../../../lib/performanceSheet'
import { compactMoney, EOD_IMAGE_WIDTH, goalGap, type EodImage } from '../../../lib/eodImage'
import { CAPTURE_METRIC_LABELS, type CaptureMetric } from '../../../store/eodSettingsStore'

type RankedStore = PerformanceRow & { overallScore: number; overallRank: number }

/* People read these inside a group chat, where the image is shown at about half size.
   Nothing here goes below 15px, and it keeps its own light palette in either theme. */

const EodSheet = forwardRef<HTMLDivElement, {
  title: string
  subtitle: string
  score: number
  scoreNote: string
  updated: string
  children: ReactNode
}>(({ title, subtitle, score, scoreNote, updated, children }, ref) => (
  <div className="pointer-events-none fixed left-[-10000px] top-0" aria-hidden="true">
    <div ref={ref} className="eod-capture-light bg-[var(--surface)] text-[var(--text)]" style={{ width: EOD_IMAGE_WIDTH }}>
      <div className="flex items-end justify-between gap-5 bg-[var(--rail)] px-7 pb-6 pt-7 text-white">
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 font-display text-[36px] font-extrabold leading-[1.05]">{title}</div>
          <div className="mt-2 text-[17px] font-medium leading-snug text-[var(--rail-text)]">{subtitle}</div>
        </div>
        <div className="flex-none text-right">
          <div className="font-display text-[52px] font-extrabold leading-none tabular-nums">{formatPercent(score)}</div>
          <div className="mt-2 text-[17px] font-medium leading-snug text-[var(--rail-text)]">{scoreNote}</div>
        </div>
      </div>
      {children}
      <div className="flex justify-between gap-4 border-t border-[var(--border)] px-7 py-4 text-[15px] font-medium text-[var(--text-secondary)]">
        <span>Luna Wireless</span>
        <span>{updated ? `As of ${updated}` : 'Just updated'}</span>
      </div>
    </div>
  </div>
))
EodSheet.displayName = 'EodSheet'

function GoalRow({ label, value, goal, percent, money = false, showAmounts = true }: {
  label: string
  value: number
  goal: number
  percent: number
  money?: boolean
  showAmounts?: boolean
}) {
  const format = money ? formatDollars : formatNumber
  const hasGoal = goal > 0
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[18px] font-semibold text-[var(--text-secondary)]">{label}</span>
        <span className="font-display text-[26px] font-extrabold leading-none tabular-nums" style={hasGoal ? { color: paceTextColor(percent) } : undefined}>
          {hasGoal ? formatPercent(percent) : '-'}
        </span>
      </div>
      {showAmounts && (
        <div className="mt-1 flex items-baseline justify-between gap-4 tabular-nums">
          <span className="whitespace-nowrap">
            <span className="font-display text-[32px] font-extrabold leading-tight">{format(value)}</span>
            {hasGoal && <span className="ml-2 text-[17px] text-[var(--text-secondary)]">of {format(goal)}</span>}
          </span>
          <span className="whitespace-nowrap text-[16px] font-medium text-[var(--text-secondary)]">{goalGap(value, goal, format)}</span>
        </div>
      )}
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--surface-3)]">
        <div className="h-full rounded-full" style={{ width: `${Math.min(Math.max(percent, 0), 100)}%`, background: paceColor(percent) }} />
      </div>
    </div>
  )
}

function Figures({ items }: { items: (readonly [label: string, value: string])[] }) {
  if (!items.length) return null
  return (
    <div
      className="grid gap-y-5 border-t border-[var(--border)] px-4 py-5 text-center"
      style={{ gridTemplateColumns: `repeat(${items.length > 6 ? 4 : items.length}, minmax(0, 1fr))` }}
    >
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <div className="font-display text-[25px] font-extrabold leading-none tabular-nums">{value}</div>
          <div className="mt-1.5 text-[15px] font-medium text-[var(--text-secondary)]">{label}</div>
        </div>
      ))}
    </div>
  )
}

export const StoreEodSheet = forwardRef<HTMLDivElement, { row: RankedStore; storeCount: number; updated: string }>(
  ({ row, storeCount, updated }, ref) => {
    const dealer = dealerInfoForRow(row)
    return (
      <EodSheet
        ref={ref}
        title={dealer.nickname || row.store}
        subtitle={[dealer.location, row.storeCode].filter(Boolean).join(', ')}
        score={row.overallScore}
        scoreNote={`#${row.overallRank} of ${storeCount} stores`}
        updated={updated}
      >
        <div className="space-y-6 px-7 py-6">
          <GoalRow label="Net revenue" value={row.netRevenue} goal={row.netRevenueGoal} percent={row.netRevenuePct} money />
          <GoalRow label="Accessories" value={row.accessoryRevenue} goal={row.accessoryGoal} percent={row.accessoryPct} money />
          <GoalRow label="Total PP" value={row.totalPp} goal={row.dortGoal} percent={row.ppPct} />
        </div>
        <Figures items={[
          ['VL', formatNumber(row.vl)],
          ['BTS', formatNumber(row.bts)],
          ['HSI', formatNumber(row.hsi)],
          ['VISA', formatNumber(row.visa)],
          ['Traffic', formatNumber(row.traffic)],
          ['Conv.', formatPercent(row.postConv)],
        ]} />
      </EodSheet>
    )
  },
)
StoreEodSheet.displayName = 'StoreEodSheet'

const GOAL_METRICS: CaptureMetric[] = ['netRevenue', 'accessories', 'pp']
const STORE_COLUMNS = 'grid grid-cols-[1.5rem_minmax(0,1fr)_4.2rem_4.2rem_2.4rem_2.4rem_2.6rem] items-center gap-x-2.5'

export const DistrictEodSheet = forwardRef<HTMLDivElement, {
  total: PerformanceRow
  rows: RankedStore[]
  updated: string
  showTotals: boolean
  showTopFive: boolean
  showOutlook: boolean
  captureMetrics: CaptureMetric[]
}>(({ total, rows, updated, showTotals, showTopFive, showOutlook, captureMetrics }, ref) => {
  const topFive = [...rows].sort((a, b) => a.overallRank - b.overallRank).slice(0, 5)
  const actuals: Record<CaptureMetric, string> = {
    netRevenue: compactMoney(total.netRevenue),
    accessories: compactMoney(total.accessoryRevenue),
    pp: formatNumber(total.totalPp),
    vl: formatNumber(total.vl),
    bts: formatNumber(total.bts),
    hsi: formatNumber(total.hsi),
    visa: formatNumber(total.visa),
  }
  const amountShown = (metric: CaptureMetric) => showTotals && captureMetrics.includes(metric)
  // The goal rows already carry these amounts, so the strip only repeats them when the rows are off.
  const strip = (Object.keys(CAPTURE_METRIC_LABELS) as CaptureMetric[])
    .filter((metric) => amountShown(metric) && !(showOutlook && GOAL_METRICS.includes(metric)))

  return (
    <EodSheet
      ref={ref}
      title="District"
      subtitle={`${rows.length} ${rows.length === 1 ? 'store' : 'stores'}`}
      score={(total.netRevenuePct + total.accessoryPct + total.ppPct) / 3}
      scoreNote="of goal overall"
      updated={updated}
    >
      {showOutlook && (
        <div className="space-y-5 px-7 py-6">
          <GoalRow label="Net revenue" value={total.netRevenue} goal={total.netRevenueGoal} percent={total.netRevenuePct} money showAmounts={amountShown('netRevenue')} />
          <GoalRow label="Accessories" value={total.accessoryRevenue} goal={total.accessoryGoal} percent={total.accessoryPct} money showAmounts={amountShown('accessories')} />
          <GoalRow label="Total PP" value={total.totalPp} goal={total.dortGoal} percent={total.ppPct} showAmounts={amountShown('pp')} />
        </div>
      )}
      <Figures items={strip.map((metric) => [CAPTURE_METRIC_LABELS[metric], actuals[metric]] as const)} />
      {showTopFive && topFive.length > 0 && (
        <div className="border-t border-[var(--border)] px-7 pb-3 pt-5">
          <div className={`${STORE_COLUMNS} pb-2 text-right text-[15px] font-medium text-[var(--text-secondary)]`}>
            <span className="col-span-2 whitespace-nowrap text-left font-display text-[19px] font-extrabold text-[var(--text)]">Top {topFive.length}</span>
            <span>NR</span><span>ACC</span><span>PP</span><span>VL</span><span>BTS</span>
          </div>
          {topFive.map((row) => (
            <div key={row.store} className={`${STORE_COLUMNS} border-t border-[var(--border)] py-2.5 text-right text-[16px] font-semibold tabular-nums`}>
              <span className="text-left font-display text-[22px] font-extrabold">{row.overallRank}</span>
              <span className="min-w-0 text-left leading-tight">
                <span className="block truncate text-[17px] font-bold">{dealerInfoForRow(row).nickname || row.store}</span>
                <span className="block whitespace-nowrap text-[15px] font-semibold" style={{ color: paceTextColor(row.overallScore) }}>{formatPercent(row.overallScore)}</span>
              </span>
              <span>{compactMoney(row.netRevenue)}</span>
              <span>{compactMoney(row.accessoryRevenue)}</span>
              <span>{formatNumber(row.totalPp)}</span>
              <span>{formatNumber(row.vl)}</span>
              <span>{formatNumber(row.bts)}</span>
            </div>
          ))}
        </div>
      )}
    </EodSheet>
  )
})
DistrictEodSheet.displayName = 'DistrictEodSheet'

export function EodImagePreview({ image, title, onClose }: { image: EodImage | null; title: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const canShare = Boolean(image && typeof navigator.share === 'function' && navigator.canShare?.({ files: [image.file] }))
  const canCopy = typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write)

  useEffect(() => {
    setCopied(false)
    setError('')
  }, [image])

  const share = async () => {
    if (!image) return
    setError('')
    try {
      await navigator.share({ files: [image.file] })
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) setError('Could not share the image. Download it instead.')
    }
  }

  const copy = async () => {
    if (!image) return
    setError('')
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image.file })])
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Could not copy the image. Download it instead.')
    }
  }

  return (
    <Modal open={Boolean(image)} title={title} onClose={onClose} contentClassName="min-h-0 overscroll-contain p-4">
      {image && (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            {canShare && <Button variant="primary" className="min-h-11 flex-1" icon={<Share size={15} />} onClick={share}>Share</Button>}
            {canCopy && (
              <Button variant={canShare ? 'secondary' : 'primary'} className="min-h-11 flex-1" icon={copied ? <Check size={15} /> : <Copy size={15} />} onClick={copy}>
                {copied ? 'Copied' : 'Copy'}
              </Button>
            )}
            <a
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold text-[var(--text)] hover:bg-[var(--reveal-bg)]"
              href={image.dataUrl}
              download={image.file.name}
            >
              <Download size={15} /> Download
            </a>
          </div>
          {error && <p role="alert" className="mb-3 text-sm text-[var(--status-danger-text)]">{error}</p>}
          <img src={image.dataUrl} alt={title} className="mx-auto block h-auto w-full rounded-lg border border-[var(--border)]" />
        </>
      )}
    </Modal>
  )
}
