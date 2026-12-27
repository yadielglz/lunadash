import { useEffect, useState } from 'react'
import { KeyRound, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { accessRoleLabel, useUiStore } from '../../store/uiStore'
import { cn } from '../../lib/utils'
import { LunaWirelessLogo } from '../brand/LunaWirelessLogo'
import { navGroupsForRole } from './navigation'

const NARROW_QUERY = '(max-width: 1099px)'

function useNarrowViewport() {
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW_QUERY).matches)
  useEffect(() => {
    const media = window.matchMedia(NARROW_QUERY)
    const update = () => setNarrow(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return narrow
}

export function AppRail({ onOpenTransferGuide }: { onOpenTransferGuide: () => void }) {
  const { accessLabel, accessRole, activeTab, clearStoreSession, railCollapsed, setTab, toggleRail } = useUiStore()
  const narrow = useNarrowViewport()
  const collapsed = narrow || railCollapsed
  const itemClass = cn(
    'rail-item flex w-full items-center rounded-lg text-left text-sm font-medium transition-colors',
    collapsed ? 'h-10 justify-center' : 'h-9 gap-3 px-3',
  )

  return (
    <aside className={cn('app-rail hidden min-h-0 flex-col md:flex', collapsed ? 'w-16' : 'w-60')}>
      <div className={cn('flex h-16 shrink-0 items-center', collapsed ? 'justify-center' : 'gap-3 px-5')}>
        <LunaWirelessLogo tone="dark-surface" className="h-9 w-9 shrink-0" />
        {!collapsed && <span className="font-display text-lg font-bold text-white">LunaDash</span>}
      </div>

      <nav aria-label="Workspaces" className={cn('min-h-0 flex-1 overflow-y-auto pb-4', collapsed ? 'px-2.5' : 'px-3')}>
        {navGroupsForRole(accessRole).map((group, index) => (
          <div key={group.label ?? 'top'} className={cn(index > 0 && (collapsed ? 'mt-2 border-t border-[var(--rail-border)] pt-2' : 'mt-5'))}>
            {group.label && !collapsed && (
              <div className="px-3 pb-1.5 text-2xs font-medium text-[var(--rail-text)] opacity-80">{group.label}</div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  title={collapsed ? item.label : undefined}
                  className={itemClass}
                >
                  <item.icon size={18} className="shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className={cn('shrink-0 space-y-0.5 border-t border-[var(--rail-border)] py-3', collapsed ? 'px-2.5' : 'px-3')}>
        <button type="button" onClick={onOpenTransferGuide} title="Port-in guide" aria-label={collapsed ? 'Port-in guide' : undefined} className={itemClass}>
          <KeyRound size={18} className="shrink-0" />
          {!collapsed && <span>Port-in guide</span>}
        </button>
        {!narrow && (
          <button type="button" onClick={toggleRail} title={collapsed ? 'Expand menu' : undefined} aria-label={collapsed ? 'Expand menu' : undefined} className={itemClass}>
            {collapsed ? <PanelLeftOpen size={18} className="shrink-0" /> : <PanelLeftClose size={18} className="shrink-0" />}
            {!collapsed && <span>Collapse menu</span>}
          </button>
        )}
        <button type="button" onClick={clearStoreSession} title="Sign out" aria-label="Sign out" className={cn(itemClass, !collapsed && 'h-auto py-2')}>
          <LogOut size={18} className="shrink-0" />
          {!collapsed && (
            <span className="min-w-0">
              <span className="block">Sign out</span>
              <span className="block truncate text-2xs opacity-80">{[accessLabel, accessRoleLabel(accessRole)].filter(Boolean).join(', ')}</span>
            </span>
          )}
        </button>
      </div>
    </aside>
  )
}
