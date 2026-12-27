import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { KeyRound, Settings } from 'lucide-react'
import { useUiStore } from '../../store/uiStore'
import { canAccessTab } from '../../lib/accessControl'
import { CarrierTransferModal } from '../features/transfers/CarrierTransferModal'
import { AppRail } from './AppRail'
import { CommandMenu, type CommandAction } from './CommandMenu'
import { navGroupsForRole, SETTINGS_SHORTCUTS } from './navigation'
import { PhoneMenu, PhoneTabBar } from './PhoneNav'
import { TopBar } from './TopBar'

export function AppShell({ children, activeKey }: { children: ReactNode; activeKey: string }) {
  const { accessRole, setSettingsSection, setTab } = useUiStore()
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false)
  const [commandMenuOpen, setCommandMenuOpen] = useState(false)
  const [transferGuideOpen, setTransferGuideOpen] = useState(false)
  const closePhoneMenu = useCallback(() => setPhoneMenuOpen(false), [])
  const openTransferGuide = useCallback(() => setTransferGuideOpen(true), [])

  const commandActions = useMemo<CommandAction[]>(() => [
    ...navGroupsForRole(accessRole).flatMap((group) => group.items).map((item) => ({
      id: item.id,
      label: item.label,
      helper: item.helper,
      icon: item.icon,
      keywords: item.id,
      run: () => setTab(item.id),
    })),
    {
      id: 'port-in-guide',
      label: 'Port-in guide',
      helper: 'Account numbers and transfer PINs',
      icon: KeyRound,
      keywords: 'carrier transfer pin account number att verizon xfinity spectrum metro cricket',
      run: openTransferGuide,
    },
    ...(canAccessTab(accessRole, 'settings') ? SETTINGS_SHORTCUTS : []).map((item) => ({
      id: `settings-${item.section}`,
      label: item.label,
      helper: item.helper,
      icon: Settings,
      keywords: item.keywords,
      run: () => {
        setSettingsSection(item.section)
        setTab('settings')
      },
    })),
  ], [accessRole, openTransferGuide, setSettingsSection, setTab])

  useEffect(() => {
    const toggleCommandMenu = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandMenuOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', toggleCommandMenu)
    return () => window.removeEventListener('keydown', toggleCommandMenu)
  }, [])

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <AppRail onOpenTransferGuide={openTransferGuide} />

      <div className="flex min-h-0 min-w-0 flex-col">
        <TopBar onOpenCommandMenu={() => setCommandMenuOpen(true)} />
        <main id="main-content" className="relative min-h-0 flex-1 overflow-hidden" tabIndex={-1}>
          <div key={activeKey} className="app-page-viewport absolute inset-0 overflow-y-auto overflow-x-hidden">
            {children}
          </div>
        </main>
        <PhoneTabBar moreOpen={phoneMenuOpen} onOpenMore={() => setPhoneMenuOpen(true)} />
      </div>

      <PhoneMenu open={phoneMenuOpen} onClose={closePhoneMenu} onOpenTransferGuide={openTransferGuide} />
      <CommandMenu open={commandMenuOpen} onClose={() => setCommandMenuOpen(false)} actions={commandActions} />
      <CarrierTransferModal open={transferGuideOpen} onClose={() => setTransferGuideOpen(false)} />
    </div>
  )
}
