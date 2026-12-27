import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { dbMarkAccessOnboarded } from '../lib/supabase'
import { useUiStore, type AccessRole } from '../store/uiStore'
import { Modal } from './ui/Modal'
import { Button } from './ui/Button'
import { LunaWirelessLogo } from './brand/LunaWirelessLogo'

type Step = {
  title: string
  body: string
  bullets: string[]
}

const ROLE_COPY: Record<AccessRole, Step[]> = {
  admin: [
    {
      title: 'See every store from one place.',
      body: 'This admin session can view the full business, manage stores, and keep access organized from Settings.',
      bullets: ['Choose All stores in the top bar for district totals.', 'Create managers and store access sessions from Access.'],
    },
    {
      title: 'Start on Today.',
      body: 'Daily work lives in Today, Schedule and District. Setup lives in Settings.',
      bullets: ['Today shows results, coverage and open tasks.', 'Use Settings to manage users, weather, stores, schedule blocks, and sync.'],
    },
    {
      title: 'One login per person.',
      body: 'Every user should have their own dealer code and PIN so the app can show the correct store and role.',
      bullets: ['Disable old codes instead of sharing them.', 'Use display role for passive TV or monitor screens.'],
    },
  ],
  manager: [
    {
      title: 'Here is how your store runs in LunaDash.',
      body: 'Today shows results, who is on the floor and what is still open.',
      bullets: ['Tick off checklist items straight from Today.', 'Search in the top bar jumps to any page.'],
    },
    {
      title: 'Set up the store in Settings.',
      body: 'Managers can maintain local store details, employees, schedule blocks, and store-level access.',
      bullets: ['District shows your ranking, refreshed every minute.', 'Create store access for your team or display screens.'],
    },
    {
      title: 'Reusable shift blocks save time.',
      body: 'Build named shifts in Settings, then use them while creating the weekly schedule.',
      bullets: ['Weeks can follow the company Thursday to Wednesday flow.', 'Print preview creates a cleaner schedule for posting.'],
    },
  ],
  district_manager: [
    {
      title: 'Your district, one store at a time.',
      body: 'This district manager session can move between assigned district stores without opening admin-only tools.',
      bullets: ['Click the store name in the top bar to switch.', 'Every page follows the store you choose.'],
    },
    {
      title: 'Work each store in context.',
      body: 'Store data loads after you choose a location, so schedule edits and settings apply to the active store.',
      bullets: ['Switch stores from the top bar.', 'Use Settings for weather, scheduling, store details, and configured stores.'],
    },
    {
      title: 'Keep district coverage aligned.',
      body: 'Reusable shift blocks and weekly tools are available for each selected store.',
      bullets: ['Confirm the selected store before editing.', 'Print preview creates a cleaner schedule for posting.'],
    },
  ],
  employee: [
    {
      title: 'Here is your store.',
      body: 'You will see today’s results, the schedule and announcements.',
      bullets: ['Today shows results and who is working.', 'Schedule keeps upcoming shifts easy to check.'],
    },
    {
      title: 'Check it during your shift.',
      body: 'Look at Today for the numbers and Schedule for your next shift.',
      bullets: ['District shows how your store ranks.', 'Weather lives in Settings when store planning needs it.'],
    },
    {
      title: 'Your PIN is yours alone.',
      body: 'Access is tied to the assigned role and store, so each person should use their own code.',
      bullets: ['Do not share PINs between users.', 'Ask a manager if store access needs to change.'],
    },
  ],
  display: [],
}

export function FirstLoginOnboarding() {
  const [stepIndex, setStepIndex] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { accessId, accessRole, needsOnboarding, setAccessOnboarded } = useUiStore()

  if (!needsOnboarding || !accessRole || accessRole === 'display') return null

  const steps = ROLE_COPY[accessRole]
  const step = steps[stepIndex]
  const isLast = stepIndex === steps.length - 1

  const finish = async () => {
    if (!accessId) {
      setAccessOnboarded()
      return
    }
    setSaving(true)
    setError('')
    try {
      await dbMarkAccessOnboarded(accessId)
      setAccessOnboarded()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not finish setup.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={() => undefined} size="md" ariaLabel="Welcome to LunaDash" >
      <div className="onboarding-flow space-y-6">
        <div>
          <LunaWirelessLogo className="h-12 w-12" />
          <h2 className="mt-5 text-2xl font-bold leading-tight text-[var(--text)]">{step.title}</h2>
          <p className="mt-2 text-base text-[var(--text-secondary)]">{step.body}</p>
        </div>

        <ul className="space-y-2.5">
          {step.bullets.map((bullet) => (
            <li key={bullet} className="flex items-start gap-2.5 text-sm text-[var(--text)]">
              <CheckCircle2 size={18} className="mt-px shrink-0 text-[var(--accent)]" />
              {bullet}
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          {steps.map((item, index) => (
            <button
              key={item.title}
              type="button"
              aria-label={`Go to onboarding step ${index + 1}`}
              onClick={() => setStepIndex(index)}
              aria-current={index === stepIndex ? 'step' : undefined}
              className={`h-2 rounded-full transition-all ${index === stepIndex ? 'w-7 bg-[var(--accent)]' : 'w-2 bg-[var(--border-strong)]'}`}
            />
          ))}
        </div>

        {error && <p className="text-center text-xs font-medium text-[var(--status-danger-text)]" role="alert">{error}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button
            variant="ghost"
            disabled={stepIndex === 0 || saving}
            onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
          >
            Back
          </Button>
          {isLast ? (
            <Button variant="primary" loading={saving} icon={<CheckCircle2 size={16} />} onClick={finish}>
              Start using LunaDash
            </Button>
          ) : (
            <Button variant="primary" onClick={() => setStepIndex((index) => Math.min(steps.length - 1, index + 1))}>
              Continue
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
