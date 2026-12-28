import {
  BadgeDollarSign,
  Calculator,
  CalendarDays,
  CalendarPlus,
  FileText,
  LayoutDashboard,
  ListChecks,
  Monitor,
  ReceiptText,
  Settings,
  ShieldCheck,
  Smartphone,
  Target,
  Trophy,
  UploadCloud,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { AccessRole, Tab } from '../../store/uiStore'
import { canAccessTab } from '../../lib/accessControl'

export type NavItem = {
  id: Tab
  icon: LucideIcon
  label: string
  /** Shorter label for the phone tab bar. */
  short?: string
  helper: string
}

export const NAV_GROUPS: { label: string | null; items: NavItem[] }[] = [
  {
    label: null,
    items: [
      { id: 'home', icon: LayoutDashboard, label: 'Today', helper: 'Results, coverage and open work' },
    ],
  },
  {
    label: 'Floor',
    items: [
      { id: 'schedule', icon: CalendarDays, label: 'Schedule', helper: 'Coverage and shifts' },
      { id: 'appointments', icon: CalendarPlus, label: 'Appointments', helper: 'Customer visits and follow-ups' },
      { id: 'tasks', icon: ListChecks, label: 'Checklist', helper: 'Opening and closing duties' },
      { id: 'devices', icon: Smartphone, label: 'Demo devices', helper: 'Activation, audits and staff equipment' },
      { id: 'protect', icon: ShieldCheck, label: 'Protection lookup', helper: 'Find a protector by device' },
    ],
  },
  {
    label: 'Results',
    items: [
      { id: 'district', icon: Trophy, label: 'District', helper: 'Store ranking and gaps' },
      { id: 'goals', icon: Target, label: 'Goals', helper: 'Targets, pace and past days' },
      { id: 'nr-tracking', icon: ReceiptText, label: 'Sales log', helper: 'Record sales and post them to the tracker' },
      { id: 'mrc-calculator', icon: Calculator, label: 'Plan calculator', helper: 'Monthly charge and net revenue by plan' },
      { id: 'commission', icon: BadgeDollarSign, label: 'Commissions', helper: 'Earnings by rep' },
      { id: 'reports', icon: FileText, label: 'Reports', helper: 'Preview and print' },
      { id: 'updates', icon: UploadCloud, label: 'Data updates', short: 'Update', helper: 'Post numbers to the tracker' },
    ],
  },
  {
    label: 'Store',
    items: [
      { id: 'employees', icon: Users, label: 'Team', helper: 'People and availability' },
      { id: 'display', icon: Monitor, label: 'Store display', helper: 'Customer-facing screen' },
      { id: 'settings', icon: Settings, label: 'Settings', helper: 'Theme, access, sync and displays' },
    ],
  },
]

export const PHONE_TABS: Tab[] = ['home', 'district', 'updates', 'settings']

export const SETTINGS_SHORTCUTS = [
  { section: 'general', label: 'Theme and display size', helper: 'Settings', keywords: 'general theme zoom time temperature dark light' },
  { section: 'weather', label: 'Weather and radar', helper: 'Settings', keywords: 'forecast location temperature' },
  { section: 'display', label: 'Store display timing', helper: 'Settings', keywords: 'screen kiosk slides interval' },
  { section: 'remote', label: 'Kiosk approvals', helper: 'Settings', keywords: 'remote kiosk approve refresh' },
  { section: 'announcements', label: 'Announcements', helper: 'Settings', keywords: 'messages news alerts' },
  { section: 'access', label: 'Users and PINs', helper: 'Settings', keywords: 'user login access roles pin' },
  { section: 'sync', label: 'Sync status', helper: 'Settings', keywords: 'supabase database sheet' },
  { section: 'about', label: 'About LunaDash', helper: 'Settings', keywords: 'version build support update' },
] as const

const ALL_ITEMS = NAV_GROUPS.flatMap((group) => group.items)

export function navItem(id: Tab) {
  return ALL_ITEMS.find((item) => item.id === id)
}

export function navGroupsForRole(role: AccessRole | null) {
  return NAV_GROUPS
    .map((group) => ({ ...group, items: group.items.filter((item) => canAccessTab(role, item.id)) }))
    .filter((group) => group.items.length > 0)
}
