import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Delete } from 'lucide-react'
import { dbConfirmPin } from '../lib/supabase'
import { LunaWirelessLogo } from './brand/LunaWirelessLogo'

const PAD = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', '⌫'],
]

/** Asks for the signed-in person's PIN again. The server checks it and limits tries. */
export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [input, setInput] = useState('')
  const [shake, setShake] = useState(false)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  const tryUnlock = useCallback(async (pin: string) => {
    setChecking(true)
    setError('')
    try {
      const result = await dbConfirmPin(pin)
      if (result.status === 'ok') {
        onUnlock()
        return
      }
      setError(result.status === 'locked'
        ? `Too many wrong PINs. Try again in ${result.retry_minutes} min.`
        : result.status === 'signed_out' ? 'Your sign-in ended. Sign in again.' : 'That PIN is not right.')
      setShake(true)
      window.setTimeout(() => setShake(false), 500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check your PIN.')
    } finally {
      setInput('')
      setChecking(false)
    }
  }, [onUnlock])

  const handlePress = useCallback((key: string) => {
    if (checking) return
    if (key === '⌫') {
      setInput((p) => p.slice(0, -1))
      return
    }
    if (input.length >= 4) return
    const next = input + key
    setInput(next)
    if (next.length === 4) void tryUnlock(next)
  }, [checking, input, tryUnlock])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault()
        handlePress(event.key)
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        handlePress('⌫')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handlePress])

  return (
    <div className="flex min-h-full w-full flex-1 flex-col items-center justify-center bg-[var(--bg)] p-4" role="region" aria-label="Protected area">
      <motion.div
        animate={shake ? { x: [-10, 10, -8, 8, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-xs flex flex-col items-center gap-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-6 py-7 shadow-[var(--shadow-float)]"
      >
        <div className="flex flex-col items-center gap-2.5 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)]">
            <LunaWirelessLogo className="h-8 w-8" />
          </div>
          <div>
            <p className="text-[var(--text)] text-base font-bold tracking-tight">Protected page</p>
            <p className="text-[var(--text-secondary)] text-xs mt-0.5">Enter your sign-in PIN to continue</p>
          </div>
        </div>

        <div className="flex items-center gap-3" aria-label={`${input.length} of 4 PIN digits entered`}>
          {[0, 1, 2, 3].map((i) => (
            <motion.div
              key={i}
              animate={i < input.length ? { scale: 1, opacity: 1 } : { scale: 0.65, opacity: 0.35 }}
              transition={{ duration: 0.14 }}
              className="h-3 w-3 rounded-full"
              style={{ background: i < input.length ? 'var(--accent)' : 'var(--border-strong)' }}
            />
          ))}
        </div>

        <div className="min-h-[1.25rem] text-center" role="alert">
          <AnimatePresence mode="wait">
            {error ? (
              <motion.p
                key="error"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-xs font-medium text-[var(--status-danger-text)]"
              >
                {error}
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>

        <div className="grid grid-cols-3 gap-2.5 w-full">
          {PAD.flat().map((key, idx) => {
            if (!key) return <div key={idx} />
            return (
              <button
                key={idx}
                type="button"
                disabled={checking}
                onClick={() => handlePress(key)}
                aria-label={key === '⌫' ? 'Delete digit' : key}
                className="h-12 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] text-lg font-semibold flex items-center justify-center transition-colors hover:bg-[var(--surface-3)] hover:border-[var(--border-strong)] active:scale-95 disabled:opacity-40"
              >
                {key === '⌫' ? <Delete size={18} /> : key}
              </button>
            )
          })}
        </div>
      </motion.div>
    </div>
  )
}
