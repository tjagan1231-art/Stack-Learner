// Progressive sign-in prompt. Suggested after the first completed task or ten active minutes (can be put off for a
// day); required after three completed tasks while online. Waits for a natural break: never mid-task, never over
// another dialog, and never while a text field has focus. A bottom sheet on phones, a centred dialog elsewhere.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Award, Cloud, CloudOff, Download, Flame, Smartphone } from 'lucide-react'
import { Dialog } from '../UI.jsx'
import { SignedOut } from './Account.jsx'
import { AUTH_UNREACHABLE } from './auth.mjs'
import { progressLine } from './prompt.mjs'

const SETTLE_MS = 1200
const RETRY_MS = 1500
const BENEFITS = [
  [Cloud, 'Back up your learning progress'],
  [Smartphone, 'Continue across your phone and laptop'],
  [Flame, 'Keep your streaks and achievements'],
  [Award, 'Track your whole learning journey'],
]

const busyElsewhere = () =>
  Boolean(document.querySelector('dialog[open]') || document.activeElement?.matches('textarea, select, [contenteditable="true"], input:not([type=checkbox]):not([type=radio]):not([type=button])'))

export default function SignInPrompt({ prompt, account, paused, backup, os, date, onShownChange }) {
  const { kind, completed } = prompt
  const [shown, setShown] = useState(false)
  const [form, setForm] = useState(null)
  const opener = useRef(null)
  const wasVisible = useRef(false)
  if (!kind && shown) {
    setShown(false)
    setForm(null)
  }
  const visible = Boolean(kind && shown && !paused)

  useEffect(() => {
    if (!kind || shown || paused) return
    let timer
    const attempt = () => {
      if (busyElsewhere()) timer = setTimeout(attempt, RETRY_MS)
      else {
        opener.current = document.activeElement
        setShown(true)
      }
    }
    timer = setTimeout(attempt, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [kind, shown, paused])

  // Tell the app (celebrations wait), and give focus back to where the learner was when the prompt closes.
  useEffect(() => {
    onShownChange?.(visible)
    if (wasVisible.current && !visible && opener.current?.isConnected && opener.current !== document.body) opener.current.focus()
    wasVisible.current = visible
  }, [visible, onShownChange])

  useEffect(() => {
    if (!form) return
    const frame = requestAnimationFrame(() => document.querySelector('.signin-prompt form input')?.focus())
    return () => cancelAnimationFrame(frame)
  }, [form])

  const line = useMemo(() => (visible ? progressLine(os, date) : null), [visible, os, date])
  if (!visible) return null
  const required = kind === 'required'
  const later = () => {
    prompt.later()
    setShown(false)
    setForm(null)
  }
  const open = (tab) => {
    account.clearFeedback()
    setForm(tab)
  }
  const unreachable = account.error === AUTH_UNREACHABLE
  return (
    <Dialog className="signin-prompt" title={required ? 'Create a free account to keep going' : 'Great job! Your progress matters.'} closable={!required} onClose={later}>
      {form ? (
        <>
          <button type="button" className="text-button signin-back" onClick={() => open(null)}>
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </button>
          <SignedOut key={form} account={account} initialTab={form} intro="Your progress on this device stays here and is added to your account when you sign in." />
        </>
      ) : (
        <>
          {line && (
            <p className="signin-progress">
              <strong>{line}</strong> {required ? 'Sign in to keep them safe and continue.' : 'Protect them.'}
            </p>
          )}
          <p>
            {required
              ? `You have completed ${completed} tasks as a guest. Sign in or create a free account to continue. Nothing you have done is lost.`
              : "You've started your data engineering journey. Create a free account to:"}
          </p>
          <ul className="signin-benefits">
            {BENEFITS.map(([Icon, text]) => (
              <li key={text}>
                <Icon size={17} aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
          <div className="choice-list">
            <button type="button" className="primary" data-autofocus onClick={() => open('register')}>
              Create free account
            </button>
            <button type="button" className="secondary" onClick={() => open('signin')}>
              Already have an account? Sign in
            </button>
          </div>
          {!required && (
            <button type="button" className="text-button" onClick={later}>
              Maybe later
            </button>
          )}
        </>
      )}
      {required && unreachable && (
        <div className="alert signin-outage" role="alert">
          <CloudOff size={18} aria-hidden="true" />
          <div>
            <strong>We can’t reach the account service right now.</strong>
            <p>Your progress is safe on this device. Keep studying and sign in later.</p>
            <button type="button" className="secondary" onClick={prompt.outage}>
              Continue without an account for 1 hour
            </button>
          </div>
        </div>
      )}
      {required && (
        <div className="signin-footer">
          <button type="button" className="text-button" onClick={backup}>
            <Download size={16} aria-hidden="true" />
            Download a backup of my progress
          </button>
        </div>
      )}
    </Dialog>
  )
}
