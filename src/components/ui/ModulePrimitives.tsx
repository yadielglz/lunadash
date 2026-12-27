import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react'
import { cn } from '../../lib/utils'
import { paceColor } from '../../lib/pace'

export function PageFrame({ children, width = 'wide', className }: {
  children: ReactNode
  width?: 'standard' | 'wide' | 'full'
  className?: string
}) {
  const maxWidth = width === 'standard' ? 'max-w-5xl' : width === 'wide' ? 'max-w-7xl' : 'max-w-full'
  return <div className={cn('page-frame w-full mx-auto pb-8', maxWidth, className)}>{children}</div>
}

export function SectionHeader({ title, description, icon, action, className }: {
  title: ReactNode
  description?: ReactNode
  icon?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4', className)}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {icon && <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-light)] text-[var(--accent)]" aria-hidden="true">{icon}</span>}
          <h2 className="text-base font-bold text-[var(--text)] tracking-tight">{title}</h2>
        </div>
        {description && <p className="text-xs text-[var(--text-secondary)] mt-1">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function StatusDot({ tone = 'neutral', label }: {
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger'
  label: string
}) {
  const dotColor = {
    neutral: 'bg-[var(--text-tertiary)]',
    info:    'bg-[var(--status-info)]',
    success: 'bg-[var(--status-good)]',
    warning: 'bg-[var(--status-warn)]',
    danger:  'bg-[var(--status-danger)]',
  }[tone]

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
      <span className={cn('h-1.5 w-1.5 rounded-full', dotColor)} aria-hidden="true" />
      {label}
    </span>
  )
}

type ModuleHeaderProps = {
  title: string
  description?: ReactNode
  /** Live facts about the page. Shown in place of the description. */
  meta?: ReactNode
  actions?: ReactNode
  children?: ReactNode
  className?: string
}

export function ModuleHeader({ title, description, meta, actions, children, className }: ModuleHeaderProps) {
  const detail = meta ?? description
  return (
    <header className={cn('shrink-0 px-4 pb-4 pt-5 sm:px-5 lg:px-7 lg:pt-6', className)}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="min-w-0">
          <h1 className="text-[1.625rem] font-bold leading-tight tracking-[-0.01em] text-[var(--text)]">{title}</h1>
          {detail && <div className="mt-1 text-sm text-[var(--text-secondary)]">{detail}</div>}
        </div>
        {actions && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">{actions}</div>
        )}
      </div>
      {children && <div className="mt-4 space-y-3 empty:hidden">{children}</div>}
    </header>
  )
}

/** The one selected-of-many control: views, filters, modes. */
export function SegmentedControl<T extends string>({ options, value, onChange, label, className }: {
  options: { value: T; label: ReactNode; count?: number }[]
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('control-strip max-w-full rounded-lg bg-[var(--surface-3)] p-[3px]', className)}>
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors',
              active ? 'bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-card)]' : 'text-[var(--text-secondary)] hover:text-[var(--text)]',
            )}
          >
            {option.label}
            {option.count !== undefined && <span className="tabular-nums text-[var(--text-tertiary)]">{option.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** On/off chip for filters that can combine. */
export function ToggleChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors',
        active
          ? 'border-accent/40 bg-[var(--accent-light)] text-[var(--accent)]'
          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text)]',
      )}
    >
      {children}
    </button>
  )
}

/** Titled white panel. `flush` drops the body padding for lists and tables. */
export function Panel({ title, detail, action, children, flush = false, className }: {
  title?: ReactNode
  detail?: ReactNode
  action?: ReactNode
  children: ReactNode
  flush?: boolean
  className?: string
}) {
  return (
    <section className={cn('min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]', className)}>
      {title && (
        <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-bold leading-snug text-[var(--text)]">{title}</h2>
            {detail && <p className="text-xs text-[var(--text-secondary)]">{detail}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={flush ? undefined : cn('px-4 pb-4 sm:px-5 sm:pb-5', !title && 'pt-4 sm:pt-5')}>{children}</div>
    </section>
  )
}

/** Progress toward a goal. The bar is capped; the number beside it is not. */
export function GoalBar({ percent, className }: { percent: number; className?: string }) {
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-[var(--surface-3)]', className)} aria-hidden="true">
      <div className="h-full rounded-full" style={{ width: `${Math.min(Math.max(percent, 0), 100)}%`, background: paceColor(percent) }} />
    </div>
  )
}

type EmptyStateProps = {
  icon: ReactNode
  title: string
  description: ReactNode
  action?: ReactNode
  compact?: boolean
  className?: string
}

export function EmptyState({ icon, title, description, action, compact = false, className }: EmptyStateProps) {
  return (
    <div className={cn(
      'flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-[var(--border-strong)] p-6 sm:p-10',
      compact && 'p-4 sm:p-5',
      className
    )}>
      <div className="mb-3 text-[var(--text-tertiary)]" aria-hidden="true">
        {icon}
      </div>
      <div className="max-w-md">
        <h3 className="text-base font-semibold text-[var(--text)]">{title}</h3>
        <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">{description}</p>
      </div>
      {action && <div className="mt-3.5">{action}</div>}
    </div>
  )
}

type NoticeTone = 'info' | 'success' | 'warning' | 'danger'

const noticeStyles: Record<NoticeTone, { bg: string; border: string; iconColor: string }> = {
  info: {
    bg: 'bg-[var(--status-info-bg)]',
    border: 'border-[var(--status-info-border)]',
    iconColor: 'text-[var(--status-info-text)]',
  },
  success: {
    bg: 'bg-[var(--status-good-bg)]',
    border: 'border-[var(--status-good-border)]',
    iconColor: 'text-[var(--status-good-text)]',
  },
  warning: {
    bg: 'bg-[var(--status-warn-bg)]',
    border: 'border-[var(--status-warn-border)]',
    iconColor: 'text-[var(--status-warn-text)]',
  },
  danger: {
    bg: 'bg-[var(--status-danger-bg)]',
    border: 'border-[var(--status-danger-border)]',
    iconColor: 'text-[var(--status-danger-text)]',
  },
}

const noticeIcons: Record<NoticeTone, ReactNode> = {
  info: <Info size={16} />,
  success: <CheckCircle2 size={16} />,
  warning: <TriangleAlert size={16} />,
  danger: <AlertCircle size={16} />,
}

export function InlineNotice({ tone = 'info', title, children, action, className }: {
  tone?: NoticeTone
  title?: string
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  const style = noticeStyles[tone]

  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-xl border p-3.5 transition-colors',
        style.bg,
        style.border,
        className
      )}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <span className={cn('shrink-0 mt-0.5', style.iconColor)} aria-hidden="true">{noticeIcons[tone]}</span>
      <div className="min-w-0 flex-1">
        {title && <div className="text-sm font-semibold text-[var(--text)]">{title}</div>}
        <div className="text-sm text-[var(--text-secondary)]">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function ModuleSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3 p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse', className)} role="status" aria-label="Loading module content">
      <div className="h-6 w-1/3 rounded-md bg-[var(--surface-3)]" />
      <div className="space-y-2 pt-1">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="h-10 w-full rounded-lg bg-[var(--surface-2)]" />
        ))}
      </div>
      <span className="sr-only">Loading</span>
    </div>
  )
}

export function WorkflowSteps({ steps, current, className }: { steps: string[]; current: number; className?: string }) {
  return (
    <ol className={cn('flex flex-wrap items-center gap-x-5 gap-y-2 px-4 pb-4 sm:px-5 lg:px-7', className)} aria-label="Workflow progress">
      {steps.map((step, index) => {
        const isPast = index < current
        const isCurrent = index === current
        return (
          <li
            key={step}
            className={cn(
              'flex items-center gap-2 text-sm font-medium',
              isCurrent
                ? 'text-[var(--text)]'
                : 'text-[var(--text-secondary)]'
            )}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <span className={cn(
              'flex h-5 w-5 items-center justify-center rounded-full text-2xs font-semibold',
              isCurrent
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : isPast
                ? 'bg-[var(--status-good-bg)] text-[var(--status-good-text)]'
                : 'bg-[var(--surface-3)] text-[var(--text-tertiary)]'
            )}>
              {isPast ? '✓' : index + 1}
            </span>
            <span>{step}</span>
          </li>
        )
      })}
    </ol>
  )
}
