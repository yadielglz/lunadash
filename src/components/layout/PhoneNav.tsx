import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { KeyRound, LogOut, Menu, Moon, Sun, X } from 'lucide-react'
import { accessRoleLabel, useUiStore } from '../../store/uiStore'
import { useTheme } from '../../hooks/useTheme'
import { canAccessTab } from '../../lib/accessControl'
import { cn } from '../../lib/utils'
import { navGroupsForRole, navItem, PHONE_TABS } from './navigation'

export function PhoneTabBar({ onOpenMore, moreOpen }: { onOpenMore: () => void; moreOpen: boolean }) {
  const { accessRole, activeTab, setTab } = useUiStore()
  const tabs = PHONE_TABS
    .filter((id) => canAccessTab(accessRole, id))
    .flatMap((id) => navItem(id) ?? [])
  const tabClass = (active: boolean) => cn(
    'flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-2xs font-medium',
    active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]',
  )

  return (
    <nav aria-label="Main pages" className="app-tab-bar z-50 flex shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-1 md:hidden">
      {tabs.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => setTab(item.id)}
          aria-current={activeTab === item.id ? 'page' : undefined}
          className={tabClass(activeTab === item.id)}
        >
          <item.icon size={22} strokeWidth={activeTab === item.id ? 2.25 : 1.75} />
          <span>{item.short ?? item.label}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={onOpenMore}
        aria-expanded={moreOpen}
        className={tabClass(!tabs.some((item) => item.id === activeTab))}
      >
        <Menu size={22} strokeWidth={1.75} />
        <span>More</span>
      </button>
    </nav>
  )
}

export function PhoneMenu({ open, onClose, onOpenTransferGuide }: {
  open: boolean
  onClose: () => void
  onOpenTransferGuide: () => void
}) {
  const { accessLabel, accessRole, activeTab, clearStoreSession, setTab } = useUiStore()
  const { toggleTheme, isDark } = useTheme()

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  const rowClass = 'flex min-h-12 w-full items-center gap-3.5 rounded-lg px-3 text-left text-base font-medium text-[var(--text)] active:bg-[var(--surface-2)]'

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end bg-black/50 md:hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
        >
          <motion.div
            className="flex max-h-[88dvh] w-full flex-col rounded-t-2xl bg-[var(--surface)] shadow-[var(--shadow-modal)]"
            role="dialog"
            aria-modal="true"
            aria-label="All pages"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between py-2 pl-5 pr-2">
              <span className="text-xs text-[var(--text-secondary)]">
                {[accessLabel, accessRoleLabel(accessRole)].filter(Boolean).join(', ')}
              </span>
              <button type="button" autoFocus onClick={onClose} aria-label="Close menu" className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--text-secondary)]">
                <X size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[max(1rem,var(--safe-area-bottom))]">
              {navGroupsForRole(accessRole).map((group) => {
                const items = group.items.filter((item) => !PHONE_TABS.includes(item.id) && item.id !== 'display')
                if (!items.length) return null
                return (
                  <section key={group.label ?? 'top'} className="mb-3">
                    {group.label && <h2 className="px-3 pb-1 text-xs font-medium text-[var(--text-tertiary)]">{group.label}</h2>}
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={activeTab === item.id ? 'page' : undefined}
                        onClick={() => {
                          setTab(item.id)
                          onClose()
                        }}
                        className={cn(rowClass, activeTab === item.id && 'bg-[var(--accent-light)] text-[var(--accent)]')}
                      >
                        <item.icon size={20} className="shrink-0 opacity-80" />
                        {item.label}
                      </button>
                    ))}
                  </section>
                )
              })}

              <div className="border-t border-[var(--border)] pt-2">
                <button type="button" className={rowClass} onClick={() => { onClose(); onOpenTransferGuide() }}>
                  <KeyRound size={20} className="opacity-80" /> Port-in guide
                </button>
                <button type="button" className={rowClass} onClick={toggleTheme}>
                  {isDark ? <Sun size={20} className="opacity-80" /> : <Moon size={20} className="opacity-80" />}
                  {isDark ? 'Light theme' : 'Dark theme'}
                </button>
                <button type="button" className={cn(rowClass, 'text-[var(--status-danger-text)]')} onClick={() => { onClose(); clearStoreSession() }}>
                  <LogOut size={20} className="opacity-80" /> Sign out
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
