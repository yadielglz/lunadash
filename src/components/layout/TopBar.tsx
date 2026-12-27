import { Moon, Search, Sun } from 'lucide-react'
import { getStoreProfile } from '../../config/storeProfiles'
import { useClock } from '../../hooks/useClock'
import { useTempDisplay } from '../../hooks/useTempDisplay'
import { useTheme } from '../../hooks/useTheme'
import { useWeather } from '../../hooks/useWeather'
import { getWeatherInfo } from '../../lib/openMeteo'
import { useDisplayStore } from '../../store/displayStore'
import { useUiStore } from '../../store/uiStore'
import { LunaWirelessLogo } from '../brand/LunaWirelessLogo'
import { StorePickerButton } from '../shared/StorePickerButton'
import { NotificationCenter } from './NotificationCenter'

const iconButton = 'flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--reveal-bg)] hover:text-[var(--text)]'
const searchShortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'

function StoreIdentity() {
  const storeId = useUiStore((s) => s.storeId)
  const companyName = useDisplayStore((s) => s.companyName)
  const profile = getStoreProfile(storeId)
  const isMain = storeId === 'main'
  const name = isMain ? 'All stores' : profile?.location || companyName || `Store ${storeId}`

  return (
    <span className="flex min-w-0 items-baseline gap-2">
      <span className="truncate font-display text-base font-bold text-[var(--text)]">{name}</span>
      {!isMain && <span className="shrink-0 text-xs font-normal text-[var(--text-tertiary)]">{storeId}</span>}
    </span>
  )
}

function Conditions() {
  const now = useClock()
  const timeFormat = useUiStore((s) => s.timeFormat)
  const setSettingsSection = useUiStore((s) => s.setSettingsSection)
  const setTab = useUiStore((s) => s.setTab)
  const { data } = useWeather(undefined, { useGeolocation: false })
  const { fmt, unit } = useTempDisplay()
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: timeFormat !== '24' })
  const current = data?.current_weather
  const weather = current ? getWeatherInfo(current.weathercode, current.is_day) : null

  return (
    <div className="hidden items-center gap-3 px-2 text-sm tabular-nums text-[var(--text-secondary)] lg:flex">
      {current && weather && (
        <button
          type="button"
          onClick={() => {
            setSettingsSection('weather')
            setTab('settings')
          }}
          className="rounded-md px-1.5 py-1 hover:bg-[var(--reveal-bg)] hover:text-[var(--text)]"
          title={`${weather.label}. Open forecast`}
        >
          {fmt(current.temperature)}{unit} <span className="hidden xl:inline">{weather.label.toLowerCase()}</span>
        </button>
      )}
      <span>{time}</span>
    </div>
  )
}

export function TopBar({ onOpenCommandMenu }: { onOpenCommandMenu: () => void }) {
  const { toggleTheme, isDark } = useTheme()
  const setTab = useUiStore((s) => s.setTab)
  const themeLabel = isDark ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <div className="app-top-bar relative z-40 shrink-0 border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-5 md:h-16 lg:px-7">
        <button type="button" onClick={() => setTab('home')} aria-label="Go to Today" className="mr-1 shrink-0 md:hidden">
          <LunaWirelessLogo className="h-8 w-8" />
        </button>

        <StorePickerButton variant="identity">
          <StoreIdentity />
        </StorePickerButton>

        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <Conditions />
          <button
            type="button"
            onClick={onOpenCommandMenu}
            className="mx-1 hidden h-10 w-56 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm text-[var(--text-tertiary)] transition-colors hover:border-[var(--border-strong)] md:flex xl:w-72"
          >
            <Search size={16} className="shrink-0" />
            <span className="flex-1 text-left">Go to…</span>
            <kbd className="font-sans text-2xs">{searchShortcut}</kbd>
          </button>
          <button type="button" onClick={onOpenCommandMenu} aria-label="Search" className={`${iconButton} md:hidden`}>
            <Search size={18} />
          </button>
          <NotificationCenter />
          <button type="button" onClick={toggleTheme} title={themeLabel} aria-label={themeLabel} className={`${iconButton} max-md:hidden`}>
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </div>
    </div>
  )
}
