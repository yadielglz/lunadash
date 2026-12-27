import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { ArrowDown, ArrowUp, CheckSquare, Edit2, Plus, Check, Trash2, X, Save } from 'lucide-react'
import { useTasksStore } from '../../../store/tasksStore'
import type { Task, TaskCategory } from '../../../store/tasksStore'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Input, Select } from '../../ui/Input'
import { dbSaveTasksSnapshot } from '../../../lib/supabase'
import { currentStoreId } from '../../../store/currentStoreId'
import { useUiStore } from '../../../store/uiStore'
import { useSyncStore } from '../../../store/syncStore'
import { EmptyState, ModuleHeader, Panel, SegmentedControl, StatusDot } from '../../ui/ModulePrimitives'
import { localDateKey } from '../../../lib/utils'

const today = () => localDateKey()

const CATEGORY_ORDER: TaskCategory[] = ['opening', 'closing', 'general']

function categoryLabel(category: TaskCategory) {
  return category.charAt(0).toUpperCase() + category.slice(1)
}

// ── Task row ──────────────────────────────────────────────────────────────────
function TaskRow({ task, canMoveUp, canMoveDown }: { task: Task; canMoveUp: boolean; canMoveDown: boolean }) {
  const { tasks, toggleTask, removeTask, updateTask, moveTask } = useTasksStore()
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(task.title)
  const [category, setCategory] = useState<TaskCategory>(task.category)
  const isDone = task.completedDate === today()

  useEffect(() => {
    if (!editing) {
      setTitle(task.title)
      setCategory(task.category)
    }
  }, [editing, task.category, task.title])

  const save = () => {
    if (!title.trim()) return
    updateTask(task.id, {
      title: title.trim(),
      category,
      sortOrder: category === task.category
        ? task.sortOrder
        : tasks.filter((t) => t.category === category).length,
    })
    setEditing(false)
  }

  return (
    <motion.div
      layout
      className="group flex min-h-12 items-center gap-1 border-t border-[var(--border)] px-2 sm:px-3"
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={task.title}
        onClick={() => toggleTask(task.id)}
        className="group/check flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
      >
        <span className={`flex h-[22px] w-[22px] items-center justify-center rounded-md border-2 transition-colors ${
          isDone ? 'border-[var(--status-good)] bg-[var(--status-good)] text-[var(--surface)]' : 'border-[var(--border-strong)] group-hover/check:border-[var(--accent)]'
        }`}>
          {isDone && <Check size={14} strokeWidth={3} />}
        </span>
      </button>

      {editing ? (
        <div className="grid flex-1 grid-cols-1 items-center gap-2 py-2 sm:grid-cols-[1fr_130px_auto]">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save()
              if (e.key === 'Escape') setEditing(false)
            }}
            autoFocus
          />
          <Select
            value={category}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setCategory(e.target.value as TaskCategory)}
          >
            {CATEGORY_ORDER.map((cat) => (
              <option key={cat} value={cat}>{categoryLabel(cat)}</option>
            ))}
          </Select>
          <div className="flex justify-end gap-1">
            <button
              onClick={save}
              aria-label="Save task"
              disabled={!title.trim()}
              className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--accent)] hover:bg-accent/10 disabled:opacity-40"
            >
              <Check size={14} />
            </button>
            <button
              onClick={() => setEditing(false)}
              aria-label="Cancel editing"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--text-tertiary)] hover:bg-[var(--reveal-bg)] hover:text-[var(--text)]"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      ) : (
        <span className={`flex-1 py-2.5 text-sm ${
          isDone ? 'line-through text-[var(--text-tertiary)]' : 'text-[var(--text)]'
        }`}>
          {task.title}
        </span>
      )}

      {!editing && (
        <div className="flex items-center gap-0.5 shrink-0 text-[var(--text-tertiary)] transition-opacity [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
          <button
            onClick={() => moveTask(task.id, 'up')}
            aria-label={`Move up ${task.title}`}
            title="Move up"
            disabled={!canMoveUp}
            className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--reveal-bg)] text-[var(--text-tertiary)] hover:text-[var(--text)] disabled:opacity-30 disabled:hover:text-[var(--text-tertiary)]"
          >
            <ArrowUp size={16} />
          </button>
          <button
            onClick={() => moveTask(task.id, 'down')}
            aria-label={`Move down ${task.title}`}
            title="Move down"
            disabled={!canMoveDown}
            className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--reveal-bg)] text-[var(--text-tertiary)] hover:text-[var(--text)] disabled:opacity-30 disabled:hover:text-[var(--text-tertiary)]"
          >
            <ArrowDown size={16} />
          </button>
          <button
            onClick={() => setEditing(true)}
            aria-label={`Edit ${task.title}`}
            title="Edit"
            className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--reveal-bg)] text-[var(--text-tertiary)] hover:text-[var(--accent)]"
          >
            <Edit2 size={16} />
          </button>
          <button
            onClick={() => removeTask(task.id)}
            aria-label={`Delete ${task.title}`}
            title="Delete"
            className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--reveal-bg)] text-[var(--text-tertiary)] hover:text-[var(--status-danger-text)]"
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}
    </motion.div>
  )
}

// ── Add task modal ────────────────────────────────────────────────────────────
function AddTaskModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addTask, tasks } = useTasksStore()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<TaskCategory>('general')

  useEffect(() => {
    if (open) { setTitle(''); setCategory('general') }
  }, [open])

  const save = () => {
    if (!title.trim()) return
    const sortOrder = tasks.filter((t) => t.category === category).length
    addTask({ title: title.trim(), category, sortOrder })
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="New task" size="sm">
      <div className="space-y-4">
        <Input
          label="Task"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Open registers"
          onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter') save() }}
          autoFocus
        />
        <Select
          label="Category"
          value={category}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setCategory(e.target.value as TaskCategory)}
        >
          <option value="opening">Opening</option>
          <option value="closing">Closing</option>
          <option value="general">General</option>
        </Select>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!title.trim()}>Add task</Button>
        </div>
      </div>
    </Modal>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function TasksPage() {
  const { tasks } = useTasksStore()
  const storeId = useUiStore((s) => s.storeId)
  const syncEntry = useSyncStore((s) => s.entries.tasks)
  const [filter, setFilter] = useState<'all' | TaskCategory>('all')
  const [addOpen, setAddOpen] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [saveMessage, setSaveMessage] = useState('')

  const todayStr = today()
  const done = tasks.filter((t) => t.completedDate === todayStr).length

  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  const visibleTasks = filter === 'all'
    ? tasks
    : tasks.filter((t) => t.category === filter)
  const sortedVisibleTasks = [...visibleTasks].sort((a, b) => (
    CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
    || a.sortOrder - b.sortOrder
    || a.createdAt.localeCompare(b.createdAt)
  ))

  const grouped = CATEGORY_ORDER.map((cat) => ({
    cat,
    tasks: sortedVisibleTasks.filter((t) => t.category === cat),
  })).filter((g) => g.tasks.length > 0)

  const saveTasks = async () => {
    if (storeId === 'main') {
      setSaveState('error')
      setSaveMessage('Select a single store before saving tasks.')
      return
    }

    setSaveState('saving')
    setSaveMessage('')
    try {
      await dbSaveTasksSnapshot(currentStoreId(), tasks)
      setSaveState('saved')
      setSaveMessage('Tasks confirmed in Supabase Database Sync.')
    } catch (err) {
      setSaveState('error')
      setSaveMessage(err instanceof Error ? err.message : 'Task save could not be confirmed.')
    }
  }

  const syncTone = syncEntry.state === 'error'
    ? 'danger'
    : syncEntry.state === 'saving'
      ? 'info'
      : syncEntry.state === 'synced'
        ? 'success'
        : 'neutral'

  return (
    <div className="operations-page tasks-page flex h-full flex-col overflow-hidden">
      <ModuleHeader
        title="Checklist"
        description="Keep opening, closing, and general tasks visible and moving throughout the day."
        meta={<span>{dateLabel}, {done} of {tasks.length} done</span>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusDot tone={syncTone} label={syncEntry.state} />
            {saveMessage && (
              <span className={`hidden md:inline text-xs ${saveState === 'error' ? 'text-[var(--status-danger-text)]' : 'text-[var(--accent)]'}`}>
                {saveMessage}
              </span>
            )}
            <Button
              size="sm"
              variant={saveState === 'saved' ? 'accent' : 'secondary'}
              icon={<Save size={15} />}
              loading={saveState === 'saving'}
              onClick={saveTasks}
              disabled={storeId === 'main'}
            >
              Save
            </Button>
            <Button size="sm" icon={<Plus size={15} />} onClick={() => setAddOpen(true)}>New task</Button>
          </div>
        }
      >
        {tasks.length > 0 && (
          <SegmentedControl
            label="Task category"
            className="w-fit"
            value={filter}
            onChange={setFilter}
            options={(['all', ...CATEGORY_ORDER] as const).map((value) => ({
              value,
              label: value === 'all' ? 'All' : categoryLabel(value),
              count: tasks.filter((task) => (value === 'all' || task.category === value) && task.completedDate !== todayStr).length,
            }))}
          />
        )}
      </ModuleHeader>

      {/* Task list */}
      <div className="operations-content flex-1 overflow-y-auto px-4 pb-8 sm:px-5 lg:px-7">
        {tasks.length === 0 ? (
          <EmptyState
            className="mx-auto max-w-md"
            icon={<CheckSquare size={23} />}
            title="Your checklist is ready to build"
            description="Add opening, closing, or general tasks for the team."
            action={<Button variant="primary" icon={<Plus size={14} />} onClick={() => setAddOpen(true)}>New task</Button>}
          />
        ) : grouped.length === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--text-secondary)]">No {filter} tasks yet.</p>
        ) : (
          <div className="grid items-start gap-4 xl:grid-cols-2">
            {grouped.map(({ cat, tasks: catTasks }) => {
              const catDone = catTasks.filter((task) => task.completedDate === todayStr).length
              return (
                <Panel
                  key={cat}
                  flush
                  title={categoryLabel(cat)}
                  action={
                    <span className={`text-sm tabular-nums ${catDone === catTasks.length ? 'font-semibold text-[var(--status-good-text)]' : 'text-[var(--text-secondary)]'}`}>
                      {catDone === catTasks.length ? 'All done' : `${catDone} of ${catTasks.length}`}
                    </span>
                  }
                >
                  {catTasks.map((task, index) => (
                    <TaskRow key={task.id} task={task} canMoveUp={index > 0} canMoveDown={index < catTasks.length - 1} />
                  ))}
                </Panel>
              )
            })}
          </div>
        )}
      </div>

      <AddTaskModal open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  )
}
