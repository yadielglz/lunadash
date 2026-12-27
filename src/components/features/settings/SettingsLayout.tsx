import React from 'react'
import { Panel, SegmentedControl } from '../../ui/ModulePrimitives'

export function Section({ title, children }: { icon?: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <Panel title={title} flush className="mb-5">
      <div className="space-y-3 px-4 pb-4 sm:px-5">{children}</div>
    </Panel>
  )
}

export function Row({ label, description, children, layout = 'default' }: { label: string; description?: string; children: React.ReactNode; layout?: 'default' | 'stacked' }) {
  return (
    <div className={`-mx-4 flex flex-col gap-3 border-t border-[var(--border)] px-4 pt-3 sm:-mx-5 sm:px-5 ${layout === 'default' ? 'sm:flex-row sm:items-center sm:justify-between sm:gap-6' : ''}`}>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-[var(--text)]">{label}</div>
        {description && <div className="mt-0.5 text-xs text-[var(--text-secondary)]">{description}</div>}
      </div>
      <div className={layout === 'default' ? 'sm:flex-shrink-0' : 'w-full'}>{children}</div>
    </div>
  )
}

export function Segment<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return <SegmentedControl label="Options" options={options} value={value} onChange={onChange} className="w-fit" />
}
