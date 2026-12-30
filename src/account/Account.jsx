// Optional account screens: sign in, register, reset password, sync status, sign out and account deletion.
// Rendered inside Settings ("Sync across devices"); the conflict question is a dialog of its own.
import { useId, useState } from 'react'
import { Check, Cloud, CloudAlert, CloudCheck, CloudOff, Eye, EyeOff, KeyRound, LoaderCircle, LogOut, Mail, RefreshCw, Trash2, UserRound } from 'lucide-react'
import { emailProblem, passwordProblems, PASSWORD_RULES, SOCIAL_PROVIDERS } from './auth.mjs'
import { Dialog } from '../UI.jsx'

const PHASES = {
  off: ['Not signed in', CloudOff],
  syncing: ['Syncing…', Cloud],
  pending: ['Changes pending', Cloud],
  synced: ['Synced', CloudCheck],
  offline: ['Offline · will sync later', CloudOff],
  error: ['Sync problem', CloudAlert],
  choice: ['Choose which data to keep', CloudAlert],
  'choice-later': ['Sync paused until you choose', CloudAlert],
}

const when = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export function AccountButton({ account, onOpen }) {
  if (!account.config && !account.user) return null
  const signedIn = account.signedIn
  const [text, Icon] = signedIn ? PHASES[account.phase] : ['Sign in to sync', UserRound]
  const label = signedIn ? `Account ${account.user.email}: ${text}` : 'Sign in to sync across devices'
  return (
    <button type="button" className={`account-button phase-${signedIn ? account.phase : 'out'}`} onClick={onOpen} aria-label={label} title={label}>
      <Icon size={17} aria-hidden="true" />
      <span>{signedIn ? account.user.email.slice(0, 1).toUpperCase() : 'Sign in'}</span>
    </button>
  )
}

function TextField({ label, error, hint, describedBy, ...input }) {
  const id = useId()
  const ids = [error && `${id}-error`, hint && `${id}-hint`, describedBy].filter(Boolean).join(' ') || undefined
  return (
    <label className="field-label account-field">
      {label}
      <input aria-invalid={Boolean(error)} aria-describedby={ids} {...input} />
      {hint && (
        <small id={`${id}-hint`} className="hint">
          {hint}
        </small>
      )}
      {error && (
        <small id={`${id}-error`} className="field-error">
          {error}
        </small>
      )}
    </label>
  )
}

function PasswordField({ label, value, onChange, error, autoComplete, describedBy, onBlur }) {
  const [shown, setShown] = useState(false)
  const id = useId()
  return (
    <div className="field-label account-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input">
        <input id={id} type={shown ? 'text' : 'password'} value={value} onChange={onChange} onBlur={onBlur} autoComplete={autoComplete} aria-invalid={Boolean(error)} aria-describedby={[error && `${id}-error`, describedBy].filter(Boolean).join(' ') || undefined} required />
        <button type="button" className="icon-button" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onClick={() => setShown(!shown)}>
          {shown ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
      {error && (
        <small id={`${id}-error`} className="field-error">
          {error}
        </small>
      )}
    </div>
  )
}

function Rules({ id, password }) {
  return (
    <ul id={id} className="rule-list" aria-label="Password rules">
      {PASSWORD_RULES.map((rule) => {
        const met = password.length > 0 && rule.test(password)
        return (
          <li key={rule.id} className={met ? 'met' : ''}>
            <Check size={13} aria-hidden="true" />
            {rule.label}
            <span className="sr-only">{met ? ' (met)' : ' (not met yet)'}</span>
          </li>
        )
      })}
    </ul>
  )
}

function Feedback({ account }) {
  return (
    <>
      {account.error && (
        <p className="error" role="alert">
          {account.error}
        </p>
      )}
      {account.message && (
        <p className="success-note" role="status">
          {account.message}
        </p>
      )}
    </>
  )
}

function Submit({ busy, children, icon: Icon }) {
  return (
    <button type="submit" className="primary" disabled={busy} aria-busy={busy}>
      {busy ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : Icon && <Icon size={16} aria-hidden="true" />}
      {children}
    </button>
  )
}

function SignIn({ account, email, setEmail, toReset }) {
  const [password, setPasswordValue] = useState('')
  const [touched, setTouched] = useState({})
  const [tried, setTried] = useState(false)
  const emailError = (touched.email || tried) && emailProblem(email)
  const passwordError = tried && !password ? 'Enter your password.' : ''
  const unconfirmed = /confirm your email/i.test(account.error)
  return (
    <form
      noValidate
      aria-label="Sign in"
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (emailProblem(email) || !password) return
        account.signIn({ email, password })
      }}
    >
      <TextField label="Email" type="email" value={email} autoComplete="email" inputMode="email" required error={emailError} onChange={(event) => setEmail(event.target.value)} onBlur={() => setTouched({ ...touched, email: true })} />
      <PasswordField label="Password" value={password} autoComplete="current-password" error={passwordError} onChange={(event) => setPasswordValue(event.target.value)} />
      <div className="button-row">
        <Submit busy={account.busy} icon={KeyRound}>
          Sign in
        </Submit>
        <button
          type="button"
          className="secondary"
          disabled={account.busy}
          onClick={() => {
            setTouched({ ...touched, email: true })
            if (!emailProblem(email)) account.magicLink({ email })
          }}
        >
          <Mail size={16} aria-hidden="true" />
          Email me a sign-in link
        </button>
        <button type="button" className="text-button" onClick={toReset}>
          Forgot password?
        </button>
      </div>
      {SOCIAL_PROVIDERS.length > 0 && <p className="hint">Other sign-in options are coming soon.</p>}
      <Feedback account={account} />
      {unconfirmed && (
        <button type="button" className="text-button" disabled={account.busy} onClick={() => account.resend({ email })}>
          Send the confirmation email again
        </button>
      )}
    </form>
  )
}

function Register({ account, email, setEmail }) {
  const [password, setPasswordValue] = useState('')
  const [confirm, setConfirm] = useState('')
  const [touched, setTouched] = useState({})
  const [tried, setTried] = useState(false)
  const rulesId = useId()
  const anonymous = account.user?.anonymous
  const show = (field) => touched[field] || tried
  const emailError = show('email') && emailProblem(email)
  const problems = passwordProblems(password)
  const passwordError = show('password') && problems.length ? `Password needs: ${problems.join(', ').toLowerCase()}.` : ''
  const confirmError = show('confirm') && confirm !== password ? 'Passwords do not match.' : ''
  return (
    <form
      noValidate
      aria-label="Create an account"
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (emailProblem(email) || problems.length || confirm !== password) return
        account.register({ email, password })
      }}
    >
      {anonymous && <p className="hint">This device is in a Squad. Registering adds your email to that same identity, so your squad membership and history stay.</p>}
      <TextField label="Email" type="email" value={email} autoComplete="email" inputMode="email" required error={emailError} onChange={(event) => setEmail(event.target.value)} onBlur={() => setTouched({ ...touched, email: true })} />
      <p className="hint" id={`${rulesId}-intro`}>
        Your password needs:
      </p>
      <Rules id={rulesId} password={password} />
      <PasswordField label="Password" value={password} autoComplete="new-password" error={passwordError} describedBy={rulesId} onChange={(event) => setPasswordValue(event.target.value)} onBlur={() => setTouched({ ...touched, password: true })} />
      <PasswordField label="Confirm password" value={confirm} autoComplete="new-password" error={confirmError} onChange={(event) => setConfirm(event.target.value)} onBlur={() => setTouched({ ...touched, confirm: true })} />
      <div className="button-row">
        <Submit busy={account.busy}>Create account</Submit>
      </div>
      <Feedback account={account} />
    </form>
  )
}

function Reset({ account, email, setEmail }) {
  const [tried, setTried] = useState(false)
  const emailError = tried && emailProblem(email)
  return (
    <form
      noValidate
      aria-label="Reset password"
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (!emailProblem(email)) account.reset({ email })
      }}
    >
      <p className="hint">We email you a link. Open it on this device to choose a new password.</p>
      <TextField label="Email" type="email" value={email} autoComplete="email" inputMode="email" required error={emailError} onChange={(event) => setEmail(event.target.value)} />
      <div className="button-row">
        <Submit busy={account.busy} icon={Mail}>
          Send reset link
        </Submit>
      </div>
      <Feedback account={account} />
    </form>
  )
}

function NewPassword({ account, title }) {
  const [password, setPasswordValue] = useState('')
  const [tried, setTried] = useState(false)
  const rulesId = useId()
  const problems = passwordProblems(password)
  return (
    <form
      noValidate
      aria-label={title}
      className="account-card"
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (!problems.length) account.updatePassword(password)
      }}
    >
      <h4>{title}</h4>
      <Rules id={rulesId} password={password} />
      <PasswordField label="New password" value={password} autoComplete="new-password" describedBy={rulesId} error={tried && problems.length ? `Password needs: ${problems.join(', ').toLowerCase()}.` : ''} onChange={(event) => setPasswordValue(event.target.value)} />
      <div className="button-row">
        <Submit busy={account.busy} icon={KeyRound}>
          Save password
        </Submit>
      </div>
    </form>
  )
}

function Connect({ account }) {
  const [url, setUrl] = useState('')
  const [key, setKey] = useState('')
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        account.connectProject(url, key)
      }}
    >
      <p>Sync needs a free Supabase project (the same one Squad uses). If the app owner set one up, this step is already done for you; otherwise follow "Accounts and sync" in the README.</p>
      <TextField label="Project URL" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://your-project.supabase.co" inputMode="url" autoComplete="off" required />
      <TextField label="Anon (public) key" value={key} onChange={(event) => setKey(event.target.value)} autoComplete="off" spellCheck={false} required hint="Never paste the secret or service_role key." />
      <div className="button-row">
        <button type="submit" className="primary">
          Connect
        </button>
      </div>
      <Feedback account={account} />
    </form>
  )
}

function Privacy() {
  return (
    <details className="details-block">
      <summary>What is uploaded?</summary>
      <p>
        Your whole study state: progress and evidence, check-ins, notes, Lab code drafts and passing solutions, project proofs, interview and career
        records, badge history and settings. Your study data is stored in your Supabase project; database rules restrict your row to your account.
        Running focus timers and deferred badge pop-ups stay on this device. Squad sharing is separate and never includes notes or code.
      </p>
    </details>
  )
}

function SignedIn({ account }) {
  const [leaving, setLeaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState('')
  const [label, Icon] = PHASES[account.phase]
  const user = account.user
  return (
    <>
      <div className="account-card">
        <p>
          Signed in as <strong>{user.email}</strong>
        </p>
        <p className={`sync-line phase-${account.phase}`} role="status">
          <Icon size={15} aria-hidden="true" />
          {label}
          {account.phase === 'synced' && account.syncedAt && ` at ${when(account.syncedAt)}`}
        </p>
        {account.syncError && (
          <p className="error" role="alert">
            {account.syncError}
          </p>
        )}
        <div className="button-row">
          <button type="button" className="secondary" disabled={account.phase === 'syncing'} onClick={account.syncNow}>
            <RefreshCw size={16} aria-hidden="true" />
            {account.phase === 'choice-later' ? 'Choose which data to keep' : 'Sync now'}
          </button>
          <button type="button" className="secondary" onClick={() => setLeaving(true)} aria-expanded={leaving}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
        {leaving && (
          <div className="alert" role="group" aria-label="Sign out">
            <div>
              <strong>Keep your study data on this device?</strong>
              <p>Only confirmed changes are in the cloud. Anyone using this browser can read data kept here. On shared devices, sync first and remove the local copy.</p>
              <div className="button-row">
                <button type="button" className="primary" disabled={account.busy} onClick={() => account.signOut({ wipe: false }).then((done) => done && setLeaving(false))}>
                  Sign out, keep data here
                </button>
                <button type="button" className="danger-button" disabled={account.busy} onClick={() => account.signOut({ wipe: true }).then((done) => done && setLeaving(false))}>
                  Sign out and remove data here
                </button>
                <button type="button" className="text-button" onClick={() => setLeaving(false)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      {(user.needsPassword || account.recovery) && <NewPassword account={account} title={account.recovery ? 'Choose a new password' : 'Choose a password for your account'} />}
      <Feedback account={account} />
      <Privacy />
      <details className="details-block">
        <summary>Delete my account and cloud data</summary>
        <p>This permanently deletes your account, its cloud copy and any Squad memberships. Study data on this device stays until you reset it below. Type DELETE to confirm.</p>
        <label className="field-label">
          Confirmation
          <input value={confirmDelete} onChange={(event) => setConfirmDelete(event.target.value)} placeholder="DELETE" autoComplete="off" />
        </label>
        <button type="button" className="danger-button" disabled={confirmDelete !== 'DELETE' || account.busy} onClick={() => account.deleteAccount()}>
          <Trash2 size={16} aria-hidden="true" />
          Delete account and cloud data
        </button>
      </details>
    </>
  )
}

const TABS = [
  ['signin', 'Sign in'],
  ['register', 'Register'],
  ['reset', 'Reset password'],
]

export function SignedOut({ account, initialTab = 'signin', intro = 'Sign in to back up your progress and continue on another device. Guests can try three tasks first; offline, everything keeps working without an account.' }) {
  const [tab, setTab] = useState(initialTab)
  const [email, setEmail] = useState('')
  const pending = account.user?.pendingEmail
  const pick = (next) => {
    account.clearFeedback()
    setTab(next)
  }
  return (
    <>
      {intro && <p>{intro}</p>}
      {pending && <p className="hint">Waiting for you to confirm {pending}. Open the link in that email on this device.</p>}
      {account.user?.anonymous && tab === 'signin' && <p className="hint">Signing in to an existing account replaces this device's anonymous Squad identity; you may need to rejoin your squad with its invite code. To keep it, use Register instead.</p>}
      <div className="segments" role="group" aria-label="Account action">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" className={tab === id ? 'selected' : ''} aria-pressed={tab === id} onClick={() => pick(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'signin' && <SignIn account={account} email={email} setEmail={setEmail} toReset={() => pick('reset')} />}
      {tab === 'register' && <Register account={account} email={email} setEmail={setEmail} />}
      {tab === 'reset' && <Reset account={account} email={email} setEmail={setEmail} />}
      <Privacy />
    </>
  )
}

export function AccountSection({ account }) {
  return (
    <section id="sync-section" aria-labelledby="sync-heading">
      <h3 id="sync-heading">Sync across devices</h3>
      {account.notice && (
        <div className={`alert ${account.notice.tone === 'error' ? 'danger' : ''}`} role={account.notice.tone === 'error' ? 'alert' : 'status'}>
          <span>{account.notice.text}</span>
          <button type="button" className="text-button" onClick={account.dismissNotice}>
            Dismiss
          </button>
        </div>
      )}
      {!account.config ? <Connect account={account} /> : account.signedIn ? <SignedIn account={account} /> : <SignedOut account={account} />}
    </section>
  )
}

export function ConflictDialog({ account }) {
  const { conflict } = account
  const [busy, setBusy] = useState(false)
  const pick = async (choice) => {
    setBusy(true)
    await account.choose(choice)
    setBusy(false)
  }
  const line = (item) => `${item.events} study events, ${item.attempts} Lab attempts, ${item.notes} notes${item.lastDay ? `, last active ${item.lastDay}` : ''}`
  if (conflict.differentOwner) return (
    <Dialog title="Different account on this device" onClose={() => account.signOut({ wipe: false })}>
      <p>The saved workspace belongs to another account. It will not be uploaded or merged. Switch only if this is your device.</p>
      <div className="button-row">
        <button className="primary" disabled={busy} onClick={() => pick('account')}>Back up local data and switch</button>
        <button className="secondary" disabled={busy} onClick={() => account.signOut({ wipe: false })}>Cancel and sign out</button>
      </div>
    </Dialog>
  )
  return (
    <Dialog title="This device and your account both have progress" onClose={account.deferChoice}>
      <p>Choose what to keep. Nothing is changed until you pick.</p>
      {account.syncError && <p className="error" role="alert">{account.syncError}</p>}
      <ul className="plain-list">
        <li>
          <strong>This device:</strong> {line(conflict.local)}
        </li>
        <li>
          <strong>Your account:</strong> {line(conflict.cloud)}
        </li>
      </ul>
      <div className="choice-list">
        <button type="button" className="primary" disabled={busy} onClick={() => pick('merge')}>
          Merge
          <small>Keep study events and attempts from both. The newer edit wins for the same draft or lesson, and the newer copy for shared notes and settings.</small>
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={() => pick('device')}>
          Keep this device
          <small>Replace the account copy with this device's data.</small>
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={() => pick('account')}>
          Use account data
          <small>Download a backup of this device, then replace it with the account copy.</small>
        </button>
      </div>
    </Dialog>
  )
}
