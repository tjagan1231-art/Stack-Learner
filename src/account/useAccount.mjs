// React glue for optional accounts: connects the shared Supabase client, tracks the signed-in user and keeps the
// study state in step with the cloud copy. All decisions live in auth.mjs and sync.mjs.
import { useCallback, useEffect, useRef, useState } from 'react'
import { initialState } from '../engine.mjs'
import { withBadgeHistory } from '../os/achievements.mjs'
import { downloadBackup } from '../store.mjs'
import { CONFIG_EVENT, configProblem, connect, hasStoredSession, isNetwork, readConfig, readJson, storeConfig, writeJson } from '../supabaseClient.mjs'
import * as auth from './auth.mjs'
import { PUSH_DELAY, fetchRemote, mergeStates, planPull, resolveChoice, saveRemote, summary, syncMessage } from './sync.mjs'

// What this device last agreed with the cloud: { user, version, updatedAt, dirty }.
const META_KEY = 'stack-account-sync'
// When this device's study state last changed (ms); decides "newer" in a merge.
const CHANGED_KEY = 'stack-local-changed'
const MAX_WAIT = 10_000
const LINK_PARAMS = ['auth', 'code', 'error', 'error_code', 'error_description']

function readLink() {
  const query = new URLSearchParams(location.search)
  const hash = new URLSearchParams(location.hash.startsWith('#error') ? location.hash.slice(1) : '')
  const error = query.get('error_description') || hash.get('error_description')
  return { kind: query.get('auth'), code: query.has('code'), error, errorCode: query.get('error_code') || hash.get('error_code') }
}

function cleanLink() {
  const url = new URL(location.href)
  LINK_PARAMS.forEach((name) => url.searchParams.delete(name))
  if (url.hash.startsWith('#error')) url.hash = ''
  history.replaceState(history.state, '', url.toString())
}

const linkNotice = (link, signedIn) => {
  if (link.error) return { tone: 'error', text: auth.authMessage({ message: link.error, code: link.errorCode }) }
  const elsewhere = 'This link was opened in a different browser from the one you used to ask for it.'
  switch (link.kind) {
    case 'confirm':
      return { text: signedIn ? 'Email confirmed. You are signed in and your progress now syncs.' : 'Email confirmed. Sign in with your email and password.' }
    case 'magic':
      return signedIn ? { text: 'Signed in from your email link.' } : { tone: 'error', text: `${elsewhere} Open it where you asked for it, or sign in with your password.` }
    case 'recovery':
      return signedIn ? { text: 'Choose a new password below.' } : { tone: 'error', text: `${elsewhere} Ask for a new reset link on this device.` }
    case 'upgrade':
      return { text: signedIn ? 'Email linked to your Squad identity. Choose a password below.' : 'Email linked. Sign in with a magic link to finish.' }
    default:
      return null
  }
}

export function useAccount(state, setState, onLink, storageError) {
  const [config, setConfig] = useState(readConfig)
  const [link] = useState(readLink)
  const [wanted, setWanted] = useState(() => hasStoredSession() || Boolean(link.kind || link.code || link.error))
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const [notice, setNotice] = useState(null)
  const [recovery, setRecovery] = useState(false)
  const [phase, setPhase] = useState('off')
  const [syncedAt, setSyncedAt] = useState(null)
  const [syncError, setSyncError] = useState('')
  const [conflict, setConflict] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const stateRef = useRef(state)
  const userRef = useRef(null)
  const clientRef = useRef(null)
  const applied = useRef(null)
  const seq = useRef(0)
  const timer = useRef(null)
  const pendingSince = useRef(null)
  const running = useRef(null)
  const again = useRef(false)
  const paused = useRef(false)
  const syncRef = useRef(null)
  const onLinkRef = useRef(onLink)
  const blocked = useRef(false)
  useEffect(() => {
    onLinkRef.current = onLink
    blocked.current = Boolean(storageError)
  })

  useEffect(() => {
    const reconfigure = () => setConfig((current) => {
      const next = readConfig()
      return current?.url === next?.url && current?.key === next?.key ? current : next
    })
    window.addEventListener(CONFIG_EVENT, reconfigure)
    return () => window.removeEventListener(CONFIG_EVENT, reconfigure)
  }, [])

  // Connect only when there is something to do: a stored session, an email link, or the learner opening a form.
  useEffect(() => {
    if (!config || !wanted) return
    let live = true
    let subscription = null
    connect(config)
      .then(async (next) => {
        if (!live) return
        clientRef.current = next
        subscription = next.auth.onAuthStateChange((event, session) => {
          const account = auth.accountOf(session?.user)
          if (userRef.current?.id !== account?.id) {
            clearTimeout(timer.current)
            pendingSince.current = null
            paused.current = false
            setPhase('off')
            setConflict(null)
            setSyncedAt(null)
            setSyncError('')
          }
          userRef.current = account
          setUser((current) => (current?.id === account?.id && current?.anonymous === account?.anonymous && current?.needsPassword === account?.needsPassword && current?.pendingEmail === account?.pendingEmail ? current : account))
          if (event === 'PASSWORD_RECOVERY') {
            setRecovery(true)
            onLinkRef.current?.()
          }
        }).data.subscription
        // Waits until supabase-js has finished reading any ?code= from an email link.
        const { data } = await next.auth.getSession()
        if (!live) return
        if (link.kind || link.error || link.code) {
          const signedIn = Boolean(data.session?.user && !data.session.user.is_anonymous)
          setNotice(linkNotice(link, signedIn))
          if (link.kind === 'recovery' && signedIn) setRecovery(true)
          cleanLink()
          onLinkRef.current?.()
        }
        setReady(true)
      })
      .catch((problem) => {
        if (live) setError(auth.authMessage(problem, navigator.onLine))
      })
    return () => {
      live = false
      subscription?.unsubscribe()
    }
  }, [config, wanted, link])

  const getClient = useCallback(async () => {
    if (!config) throw new Error('Connect a Supabase project first.')
    setWanted(true)
    const next = await connect(config)
    clientRef.current = next
    return next
  }, [config])

  const apply = useCallback(
    (next) => {
      applied.current = next
      stateRef.current = next
      setState(next)
    },
    [setState],
  )

  const remember = (userId, row, dirty) => writeJson(META_KEY, { user: userId, version: row.version, updatedAt: row.updatedAt, dirty })
  const times = (remote) => ({ localTime: Number(localStorage.getItem(CHANGED_KEY)) || 0, remoteTime: Date.parse(remote.updatedAt) || 0 })

  // One sync at a time. 'push' sends local changes (pulling first only when the cloud moved on); 'pull' checks the cloud.
  const sync = useCallback(
    async (mode = 'pull') => {
      const supabase = clientRef.current
      const current = userRef.current
      if (!supabase || !current || current.anonymous || !stateRef.current) return
      if (paused.current || blocked.current) return false
      if (navigator.onLine === false) {
        setPhase('offline')
        return
      }
      if (running.current) {
        again.current = mode === 'pull' ? 'pull' : again.current || 'push'
        return running.current
      }
      const work = Promise.resolve().then(async () => {
        setPhase('syncing')
        try {
          let pull = mode !== 'push'
          let confirmed = false
          for (let tries = 0; tries < 4; tries += 1) {
            if (userRef.current?.id !== current.id || blocked.current) return false
            const meta = readJson(META_KEY)
            const mine = meta?.user === current.id ? meta : null
            const dirty = Boolean(mine?.dirty)
            if (!pull && mine && !dirty) {
              confirmed = true
              break
            }
            const startSeq = seq.current
            let remote = null
            let plan = 'upload'
            if (pull || !mine) {
              remote = await fetchRemote(supabase, current.id)
              if (userRef.current?.id !== current.id || blocked.current) return false
              if (seq.current !== startSeq) continue
              if (meta?.user && !mine) {
                paused.current = true
                setConflict({ user: current.id, remote, differentOwner: true })
                setPhase('choice')
                return false
              }
              plan = planPull({ userId: current.id, meta: mine, local: stateRef.current, remote, dirty })
            } else remote = { version: mine.version }
            if (plan === 'none' || plan === 'adopt') {
              if (plan === 'adopt') remember(current.id, remote, false)
              confirmed = true
              break
            }
            if (plan === 'ask') {
              paused.current = true
              setConflict({ user: current.id, remote, local: summary(stateRef.current), cloud: summary(remote.state) })
              setPhase('choice')
              return
            }
            if (plan === 'take') {
              const local = stateRef.current
              const incoming = mine ? withBadgeHistory(remote.state, local, remote.state) : remote.state
              apply({ ...incoming, active: local.active || null })
              remember(current.id, remote, false)
              confirmed = true
              break
            }
            let next = stateRef.current
            if (plan === 'merge') {
              next = mergeStates(next, remote.state, times(remote))
              apply(next)
            }
            const saved = await saveRemote(supabase, current.id, next, remote?.version ?? null)
            if (userRef.current?.id !== current.id) return false
            if (saved.conflict) {
              pull = true
              continue
            }
            remember(current.id, saved, seq.current !== startSeq)
            if (seq.current !== startSeq) {
              setPhase('pending')
              return false
            }
            confirmed = true
            break
          }
          if (!confirmed) throw new Error('Progress changed during sync. Your edits are still on this device. Try Sync now again.')
          setPhase('synced')
          setSyncedAt(Date.now())
          setSyncError('')
          return true
        } catch (problem) {
          if (userRef.current?.id !== current.id) return false
          if (isNetwork(problem) || navigator.onLine === false) setPhase('offline')
          else {
            setPhase('error')
            setSyncError(syncMessage(problem))
          }
          return false
        } finally {
          running.current = null
          const queued = again.current
          if (queued) {
            again.current = false
            setTimeout(() => syncRef.current?.(queued), 0)
          }
        }
      })
      running.current = work
      return work
    },
    [apply],
  )
  useEffect(() => {
    syncRef.current = sync
  }, [sync])

  const schedule = useCallback(() => {
    const current = userRef.current
    if (!current || current.anonymous || paused.current) return
    setPhase((phase) => phase.startsWith('choice') ? phase : navigator.onLine === false ? 'offline' : 'pending')
    const now = Date.now()
    pendingSince.current ??= now
    clearTimeout(timer.current)
    // Debounced, but never held back more than MAX_WAIT while edits keep coming.
    const wait = Math.max(0, Math.min(PUSH_DELAY, pendingSince.current + MAX_WAIT - now))
    timer.current = setTimeout(() => {
      pendingSince.current = null
      syncRef.current?.('push')
    }, wait)
  }, [])

  // Every local change (except the running timer, which is not synced) marks the device dirty and schedules a push.
  const previous = useRef(null)
  useEffect(() => {
    const before = previous.current
    previous.current = state
    stateRef.current = state
    if (!state || !before || state === applied.current) return
    if (Object.keys(state).every((key) => key === 'active' || state[key] === before[key])) return
    seq.current += 1
    localStorage.setItem(CHANGED_KEY, String(Date.now()))
    const meta = readJson(META_KEY)
    if (meta && !meta.dirty) writeJson(META_KEY, { ...meta, dirty: true })
    schedule()
  }, [state, schedule])

  const signedIn = Boolean(user && !user.anonymous)
  const userId = user?.id
  const loaded = Boolean(state)
  useEffect(() => {
    if (!signedIn || !ready || !loaded) return
    const first = setTimeout(() => sync('pull'), 0)
    const visible = () => document.visibilityState === 'visible' && sync('pull')
    const online = () => sync('pull')
    const offline = () => {
      if (!paused.current) setPhase('offline')
    }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      clearTimeout(first)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [signedIn, ready, loaded, userId, sync])

  useEffect(() => () => clearTimeout(timer.current), [])

  const redirect = (kind) => auth.redirectTo(location.href, kind)

  const run = async (work, success) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await work(await getClient())
      const text = typeof success === 'function' ? success(result) : success
      if (text) setMessage(text)
      return result ?? true
    } catch (problem) {
      setError(auth.authMessage(problem, navigator.onLine))
      return false
    } finally {
      setBusy(false)
    }
  }

  return {
    config,
    user,
    signedIn,
    // Status and the pending question only mean something for the account that is signed in now.
    phase: signedIn ? (phase === 'off' ? 'syncing' : phase) : 'off',
    syncedAt,
    syncError: signedIn ? syncError : '',
    conflict: signedIn && conflict?.user === user.id ? conflict : null,
    notice,
    recovery,
    busy,
    error,
    message,
    ready,
    checkingHistory: Boolean(config && wanted && !ready && !error) || (signedIn && (phase === 'off' || phase === 'syncing')),
    dismissNotice: () => setNotice(null),
    clearFeedback() {
      setError('')
      setMessage('')
    },
    connectProject(url, key) {
      const problem = configProblem(url, key)
      if (problem) {
        setError(problem)
        return false
      }
      setError('')
      const value = { url: url.trim().replace(/\/+$/, ''), key: key.trim() }
      setConfig(value)
      storeConfig(value)
      return true
    },
    register: ({ email, password }) =>
      run(
        (supabase) => auth.register(supabase, { email, password, redirect: redirect(userRef.current?.anonymous ? 'upgrade' : 'confirm') }),
        (result) =>
          result.signedIn
            ? 'Account created and signed in.'
            : result.upgraded
              ? `Check ${email.trim()} and open the link to confirm. Your Squad membership stays with this account; you will choose a password after confirming.`
              : `Check ${email.trim()} and open the link to confirm your account, then sign in. No email after a few minutes? Check spam, or the address may already have an account.`,
      ),
    signIn: ({ email, password }) => run((supabase) => auth.signIn(supabase, { email, password })),
    magicLink: ({ email }) => run((supabase) => auth.sendMagicLink(supabase, { email, redirect: redirect('magic') }), `Sign-in link sent to ${email.trim()}. Open it on this device.`),
    resend: ({ email }) => run((supabase) => auth.resendConfirmation(supabase, { email, redirect: redirect('confirm') }), `Confirmation email sent again to ${email.trim()}.`),
    reset: ({ email }) => run((supabase) => auth.requestReset(supabase, { email, redirect: redirect('recovery') }), `If an account uses ${email.trim()}, a reset link is on its way. Open it on this device.`),
    async updatePassword(password) {
      const done = await run((supabase) => auth.setPassword(supabase, password), 'Password saved. Use it to sign in on your other devices.')
      if (done) setRecovery(false)
      return done
    },
    syncNow: () => {
      paused.current = false
      return sync('pull')
    },
    async choose(choice) {
      const pending = conflict
      const current = userRef.current
      if (!pending || !current || pending.user !== current.id) return
      const local = stateRef.current
      if (pending.differentOwner) {
        downloadBackup(local)
        const incoming = pending.remote?.state || initialState()
        apply(incoming)
        paused.current = false
        setConflict(null)
        if (pending.remote) {
          remember(current.id, pending.remote, false)
          setSyncedAt(Date.now())
          setPhase('synced')
        } else {
          localStorage.removeItem(META_KEY)
          await sync('pull')
        }
        return
      }
      // Replacing this device's copy is safe to undo: the old copy is downloaded first.
      if (choice === 'account') downloadBackup(local)
      let result
      try {
        result = resolveChoice(choice, local, pending.remote, times(pending.remote))
      } catch (problem) {
        setSyncError(syncMessage(problem))
        return false
      }
      paused.current = false
      setConflict(null)
      if (result.state !== local) apply(result.state)
      remember(current.id, pending.remote, result.upload)
      if (result.upload) await sync('push')
      else {
        setPhase('synced')
        setSyncedAt(Date.now())
      }
    },
    deferChoice() {
      setConflict(null)
      setPhase('choice-later')
    },
    async signOut({ wipe }) {
      const meta = readJson(META_KEY)
      if (wipe && (navigator.onLine === false || meta?.user !== user.id || !(await sync('pull')) || readJson(META_KEY)?.dirty)) {
        setError('Could not confirm the cloud copy. Sync first or sign out and keep your study data here.')
        return false
      }
      if (!wipe && meta?.user === user.id && meta.dirty && navigator.onLine !== false) await sync('push')
      const done = await run((supabase) => auth.signOut(supabase))
      if (!done) return false
      clearTimeout(timer.current)
      setRecovery(false)
      if (wipe) {
        apply(initialState())
        localStorage.removeItem(META_KEY)
        localStorage.removeItem(CHANGED_KEY)
      }
      setMessage(wipe ? 'Signed out and removed study data from this device. Your account keeps the cloud copy.' : 'Signed out. Your study data stays on this device.')
      return true
    },
    async deleteAccount() {
      const done = await run((supabase) => auth.deleteAccount(supabase))
      if (!done) return false
      clearTimeout(timer.current)
      localStorage.removeItem(META_KEY)
      setMessage('Your account and its cloud copy were deleted. Study data on this device is untouched.')
      return true
    },
  }
}
