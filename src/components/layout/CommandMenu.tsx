import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Search, type LucideIcon } from 'lucide-react'
import { cn } from '../../lib/utils'

export type CommandAction = {
  id: string
  label: string
  helper: string
  icon: LucideIcon
  keywords: string
  run: () => void
}

function matchRank(action: CommandAction, query: string) {
  const label = action.label.toLowerCase()
  if (label.startsWith(query)) return 0
  if (label.includes(query)) return 1
  return `${action.helper} ${action.keywords}`.toLowerCase().includes(query) ? 2 : -1
}

export function CommandMenu({ open, onClose, actions }: {
  open: boolean
  onClose: () => void
  actions: CommandAction[]
}) {
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setSelectedIndex(0)
    const previousFocus = document.activeElement as HTMLElement | null
    return () => previousFocus?.focus()
  }, [open])

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return actions
    return actions
      .map((action) => ({ action, rank: matchRank(action, normalized) }))
      .filter((item) => item.rank >= 0)
      .sort((a, b) => a.rank - b.rank)
      .map((item) => item.action)
  }, [actions, query])

  const move = (step: number) => {
    if (!results.length) return
    const next = (selectedIndex + step + results.length) % results.length
    setSelectedIndex(next)
    listRef.current?.children[next]?.scrollIntoView({ block: 'nearest' })
  }

  const runAction = (action: CommandAction) => {
    action.run()
    onClose()
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[120] flex items-start justify-center bg-black/45 px-3 pt-[min(12vh,6rem)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          onMouseDown={onClose}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-modal)]"
            role="dialog"
            aria-modal="true"
            aria-label="Go to a page or tool"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-4">
              <Search size={18} className="shrink-0 text-[var(--text-tertiary)]" />
              <input
                autoFocus
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setSelectedIndex(0)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') onClose()
                  else if (event.key === 'ArrowDown') move(1)
                  else if (event.key === 'ArrowUp') move(-1)
                  else if (event.key === 'Enter' && results[selectedIndex]) runAction(results[selectedIndex])
                  else return
                  event.preventDefault()
                }}
                role="combobox"
                aria-expanded="true"
                aria-controls="command-results"
                aria-activedescendant={results[selectedIndex] ? `command-${results[selectedIndex].id}` : undefined}
                aria-label="Search pages, tools and settings"
                className="h-14 min-w-0 flex-1 bg-transparent text-base text-[var(--text)] outline-none placeholder:text-[var(--text-tertiary)]"
                placeholder="Search pages, tools and settings"
              />
            </div>
            <div ref={listRef} id="command-results" role="listbox" className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2">
              {results.length === 0 ? (
                <div className="px-3 py-10 text-center text-sm text-[var(--text-secondary)]">Nothing matches “{query}”.</div>
              ) : results.map((action, index) => (
                <button
                  key={action.id}
                  id={`command-${action.id}`}
                  type="button"
                  role="option"
                  aria-selected={index === selectedIndex}
                  tabIndex={-1}
                  onMouseMove={() => setSelectedIndex(index)}
                  onClick={() => runAction(action)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left',
                    index === selectedIndex && 'bg-[var(--accent-light)]',
                  )}
                >
                  <action.icon size={18} className={index === selectedIndex ? 'text-[var(--accent)]' : 'text-[var(--text-tertiary)]'} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text)]">{action.label}</span>
                  <span className="max-w-[45%] truncate text-xs text-[var(--text-tertiary)]">{action.helper}</span>
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
