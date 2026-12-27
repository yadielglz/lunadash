import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, X } from 'lucide-react'
import { useUiStore } from '../../store/uiStore'
import { isAnnouncementActive, useDisplayStore } from '../../store/displayStore'
import { useSyncStore } from '../../store/syncStore'
import { useTasksStore } from '../../store/tasksStore'
import { localDateKey } from '../../lib/utils'

export function NotificationCenter() {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const setTab = useUiStore((state) => state.setTab)
  const setSettingsSection = useUiStore((state) => state.setSettingsSection)
  const tasks = useTasksStore((state) => state.tasks)
  const announcements = useDisplayStore((state) => state.announcements)
  const syncEntries = useSyncStore((state) => state.entries)
  const today = localDateKey()

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const openTasks = tasks.filter((task) => task.completedDate !== today).length
  const activeAnnouncements = announcements.filter((announcement) => isAnnouncementActive(announcement))
  const urgentAnnouncements = activeAnnouncements.filter((announcement) => announcement.priority === 'urgent').length
  const syncProblems = Object.entries(syncEntries).filter(([, entry]) => entry.state === 'error')
  const savingAreas = Object.entries(syncEntries).filter(([, entry]) => entry.state === 'saving')

  const notices = [
    ...(syncProblems.length ? [{
      id: 'sync-errors',
      label: `${syncProblems.length} sync issue${syncProblems.length === 1 ? '' : 's'}`,
      detail: syncProblems[0]?.[1].message ?? 'Review sync status',
      tone: 'var(--status-danger)',
      run: () => {
        setSettingsSection('sync')
        setTab('settings')
      },
    }] : []),
    ...(savingAreas.length ? [{
      id: 'sync-saving',
      label: 'Syncing changes',
      detail: savingAreas[0]?.[1].message ?? 'Database sync is active',
      tone: 'var(--status-warn)',
      run: () => {
        setSettingsSection('sync')
        setTab('settings')
      },
    }] : []),
    ...(urgentAnnouncements ? [{
      id: 'urgent-announcements',
      label: `${urgentAnnouncements} urgent announcement${urgentAnnouncements === 1 ? '' : 's'}`,
      detail: 'Review active store messages',
      tone: 'var(--status-warn)',
      run: () => {
        const isSmallScreen = typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches
        if (isSmallScreen) {
          setSettingsSection('announcements')
          setTab('settings')
        } else {
          setTab('display')
        }
      },
    }] : []),
    ...(openTasks ? [{
      id: 'open-tasks',
      label: `${openTasks} checklist item${openTasks === 1 ? '' : 's'} open`,
      detail: 'Open checklist to stay on track',
      tone: 'var(--accent)',
      run: () => setTab('tasks'),
    }] : []),
  ]

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        className="relative flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--reveal-bg)] hover:text-[var(--text)]"
        onClick={() => setOpen((value) => !value)}
        aria-label={notices.length ? `Notifications, ${notices.length} open` : 'Notifications'}
        aria-expanded={open}
        title="Notifications"
      >
        <Bell size={18} />
        {notices.length > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[11px] font-bold leading-none text-[var(--accent-fg)]">
            {notices.length}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="absolute right-0 top-[calc(100%+0.5rem)] z-[90] w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-2 shadow-[var(--shadow-modal)]"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.12 }}
          >
            <div className="flex items-center justify-between px-2 py-1.5">
              <div className="text-sm font-semibold text-[var(--text)]">
                Notifications
              </div>
              <button
                type="button"
                className="rounded-md p-1 text-[var(--text-tertiary)] hover:bg-[var(--reveal-bg)] hover:text-[var(--text)]"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
              >
                <X size={13} />
              </button>
            </div>
            <div className="mt-1 space-y-1">
              {notices.length === 0 ? (
                <div className="rounded-lg bg-[var(--surface-2)] px-3 py-5 text-center text-xs text-[var(--text-secondary)]">
                  Nothing needs attention.
                </div>
              ) : notices.map((notice) => (
                <button
                  key={notice.id}
                  type="button"
                  onClick={() => {
                    notice.run()
                    setOpen(false)
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors hover:bg-[var(--surface-2)]"
                >
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: notice.tone }} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[var(--text)]">{notice.label}</span>
                    <span className="block mt-0.5 text-xs text-[var(--text-secondary)]">{notice.detail}</span>
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
