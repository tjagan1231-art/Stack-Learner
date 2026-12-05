// Squad sync over Supabase: anonymous sign-in, live feed, notifications and publishing.
// Opt-in only; without a squad nothing leaves the device.
import { useCallback, useEffect, useRef, useState } from 'react'
import { squadNews, squadStats } from './os/squad.mjs'

const CONFIG_KEY = 'stack-squad-config'
const SQUAD_KEY = 'stack-squad'
const SOUND_KEY = 'stack-squad-sound'
// Updates made offline wait here (survives app restarts) until they reach Supabase.
const OUTBOX_KEY = 'stack-squad-outbox'
const OUTBOX_LIMIT = 100
const FEED_LIMIT = 50
const MEMBER_FIELDS = 'user_id, display_name, sharing, stats, updated_at'
const EVENT_FIELDS = 'id, user_id, kind, title, created_at'

const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
const writeJson = (key, value) => (value ? localStorage.setItem(key, JSON.stringify(value)) : localStorage.removeItem(key))

const envConfig = () => {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  return url && key ? { url, key, fromEnv: true } : null
}

const jwtRole = (key) => {
  try {
    return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role
  } catch {
    return null
  }
}

export function configProblem(url, key) {
  let parsed
  try {
    parsed = new URL(url.trim())
  } catch {
    return 'Enter the Project URL, for example https://abcd.supabase.co'
  }
  if (parsed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname)) return 'The Project URL must start with https://'
  const value = key.trim()
  if (!/^[\w.-]{20,}$/.test(value)) return 'Paste the anon (public) or publishable key.'
  // A secret key in a browser app would bypass every privacy rule.
  if (value.startsWith('sb_secret_') || jwtRole(value) === 'service_role') return 'That is a secret key. Use the anon (public) or publishable key instead.'
  return ''
}

let cached = null
async function connect(config) {
  if (cached?.url === config.url && cached.key === config.key) return cached.client
  const { createClient } = await import('@supabase/supabase-js')
  const client = createClient(config.url, config.key, { auth: { storageKey: 'stack-squad-auth', persistSession: true, autoRefreshToken: true } })
  cached = { url: config.url, key: config.key, client }
  return client
}

const isNetwork = (problem) => /failed to fetch|networkerror|load failed|network request failed/i.test(problem?.message || String(problem))
const OFFLINE = "You're offline. Your ticks are saved and will be sent to the squad when you're back online."

const outbox = () => readJson(OUTBOX_KEY) || []
const dropFromOutbox = (keep) => writeJson(OUTBOX_KEY, outbox().filter(keep))

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const keyBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const sameBytes = (a, b) => a.length === b.length && a.every((value, index) => value === b[index])

// Registers this device with its push service so friends' wins arrive even when the app is closed.
async function savePush(client) {
  const { data, error } = await client.functions.invoke('squad-push', { method: 'GET' })
  if (error || !data?.publicKey) return 'unavailable'
  const key = keyBytes(data.publicKey)
  const registration = await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()
  const current = subscription?.options.applicationServerKey
  if (subscription && (!current || !sameBytes(new Uint8Array(current), key))) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const { endpoint, keys } = subscription.toJSON()
  const { error: problem } = await client.rpc('save_push', { push_endpoint: endpoint, push_p256dh: keys.p256dh, push_auth: keys.auth })
  if (problem) throw problem
  return 'on'
}

async function signedIn(client) {
  const { data } = await client.auth.getSession()
  if (data.session?.user) return data.session.user
  const { data: created, error } = await client.auth.signInAnonymously()
  if (error) throw error
  return created.user
}

function friendly(problem) {
  const text = problem?.message || String(problem)
  if (/anonymous/i.test(text) && /disabled/i.test(text)) return 'Anonymous sign-ins are off. In Supabase open Authentication > Sign In / Providers and allow anonymous sign-ins.'
  if (isNetwork(problem)) return 'Cannot reach Supabase. Check your connection and the Project URL.'
  if (/does not exist|could not find the (function|table)/i.test(text)) return 'Squad tables are missing. Run supabase/squad.sql in the Supabase SQL editor.'
  return text
}

function notifyDevice(text, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible') return false
  const options = { body: text, tag, icon: `${import.meta.env.BASE_URL}icon-192.png` }
  // Android Chrome only allows notifications through the service worker.
  Promise.resolve(navigator.serviceWorker?.getRegistration())
    .then((registration) => (registration ? registration.showNotification('Squad update', options) : new Notification('Squad update', options)))
    .catch(() => {})
  return true
}

let audio = null
const audioContext = () => {
  const Context = window.AudioContext || window.webkitAudioContext
  if (!Context) return null
  audio ??= new Context()
  return audio
}
// Soft, short, rising major-chord notes: a friend's win should feel like a small reward, not an alarm.
const CHIMES = { small: [659.25, 987.77], big: [523.25, 659.25, 783.99, 1046.5] }
let lastChime = 0
function playChime(kind) {
  const context = audioContext()
  if (!context || context.state !== 'running') return
  if (Date.now() - lastChime < 2500) return
  lastChime = Date.now()
  const notes = kind === 'plan' || kind === 'streak' ? CHIMES.big : CHIMES.small
  const master = context.createGain()
  master.gain.value = 0.16
  master.connect(context.destination)
  const start = context.currentTime + 0.02
  notes.forEach((frequency, index) => {
    const at = start + index * 0.11
    // A quiet octave overtone gives a bell-like tone instead of a plain beep.
    for (const [multiple, level] of [[1, 1], [2, 0.15]]) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency * multiple
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(level, at + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9)
      oscillator.connect(gain).connect(master)
      oscillator.start(at)
      oscillator.stop(at + 0.95)
    }
  })
}

export function useSquad(state, date) {
  const [config, setConfig] = useState(() => envConfig() || readJson(CONFIG_KEY))
  const [squad, setSquad] = useState(() => readJson(SQUAD_KEY))
  const [members, setMembers] = useState([])
  const [feed, setFeed] = useState([])
  const [userId, setUserId] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState(null)
  const [permission, setPermission] = useState(() => ('Notification' in window ? Notification.permission : 'unsupported'))
  const [sound, setSoundState] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off')
  const soundRef = useRef(sound)
  const clientRef = useRef(null)
  const membersRef = useRef([])
  const previous = useRef(null)
  const statsTimer = useRef(null)
  const pushed = useRef('')
  const userRef = useRef(null)
  const flushing = useRef(false)
  const latest = useRef({ state, date })
  const [reconnect, setReconnect] = useState(0)
  const [linked, setLinked] = useState(0)
  const [push, setPush] = useState(() => (pushSupported() ? 'off' : 'unsupported'))
  const squadId = squad?.id || null
  const sharing = Boolean(squad?.sharing)

  const saveSquad = (value) => {
    writeJson(SQUAD_KEY, value)
    setSquad(value)
  }

  const load = useCallback(async (client, id) => {
    const [memberRows, eventRows] = await Promise.all([
      client.from('squad_members').select(MEMBER_FIELDS).eq('squad_id', id),
      client.from('squad_events').select(EVENT_FIELDS).eq('squad_id', id).order('created_at', { ascending: false }).limit(FEED_LIMIT),
    ])
    if (memberRows.error) throw memberRows.error
    if (eventRows.error) throw eventRows.error
    membersRef.current = memberRows.data
    setMembers(memberRows.data)
    setFeed(eventRows.data)
    return memberRows.data
  }, [])

  // Send queued completions. Upserts ignore duplicates, so a retry after a half-finished send is harmless.
  const flush = useCallback(async () => {
    const client = clientRef.current
    const user = userRef.current
    if (!client || !user || !squadId || flushing.current || navigator.onLine === false) return
    flushing.current = true
    try {
      for (;;) {
        const pending = outbox().filter((item) => item.squad_id === squadId)
        if (!pending.length) return
        const { error: problem } = await client
          .from('squad_events')
          .upsert(pending.map(({ ref, kind, title }) => ({ ref, kind, title, squad_id: squadId, user_id: user })), { onConflict: 'squad_id,user_id,ref', ignoreDuplicates: true })
        if (problem && isNetwork(problem)) return
        const sent = new Set(pending.map((item) => item.ref))
        dropFromOutbox((item) => item.squad_id !== squadId || !sent.has(item.ref))
        if (problem) {
          setError(friendly(problem))
          return
        }
      }
    } catch (problem) {
      if (!isNetwork(problem)) setError(friendly(problem))
    } finally {
      flushing.current = false
    }
  }, [squadId])

  const scheduleStats = useCallback(() => {
    clearTimeout(statsTimer.current)
    statsTimer.current = setTimeout(() => {
      const client = clientRef.current
      const user = userRef.current
      const { state: current, date: day } = latest.current
      if (!client || !user || !squadId || !current) return
      const stats = squadStats(current, day)
      const body = JSON.stringify(stats)
      if (body === pushed.current) return
      client
        .from('squad_members')
        .update({ stats })
        .eq('squad_id', squadId)
        .eq('user_id', user)
        .then(({ error: problem }) => {
          if (!problem) pushed.current = body
          else if (!isNetwork(problem)) setError(friendly(problem))
        })
    }, 1500)
  }, [squadId])

  useEffect(() => {
    const back = () => setReconnect((count) => count + 1)
    window.addEventListener('online', back)
    return () => window.removeEventListener('online', back)
  }, [])

  const registerPush = useCallback(async () => {
    const client = clientRef.current
    if (!client || !pushSupported() || Notification.permission !== 'granted') return
    try {
      setPush(await savePush(client))
    } catch (problem) {
      setPush('off')
      if (!isNetwork(problem)) setError(friendly(problem))
    }
  }, [])

  useEffect(() => {
    if (!config || !squadId) return
    let live = true
    let client = null
    let channel = null
    const start = async () => {
      try {
        client = await connect(config)
        const user = await signedIn(client)
        if (!live) return
        clientRef.current = client
        userRef.current = user.id
        setUserId(user.id)
        const rows = await load(client, squadId)
        if (!live) return
        if (!rows.some((row) => row.user_id === user.id)) {
          setError('This device is no longer in the squad. Leave it here, then join again with the invite code.')
          return
        }
        setError('')
        channel = client
          .channel(`squad-${squadId}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'squad_events', filter: `squad_id=eq.${squadId}` }, ({ new: row }) => {
            setFeed((list) => [row, ...list.filter((item) => item.id !== row.id)].slice(0, FEED_LIMIT))
            if (row.user_id === user.id) return
            const name = membersRef.current.find((member) => member.user_id === row.user_id)?.display_name || 'A friend'
            const text = `${name} ${row.title}`
            setToast({ id: row.id, text })
            // One notification slot per friend, so a burst (or a spammy member) replaces instead of stacking.
            const shownOnDevice = notifyDevice(text, `squad-${row.user_id}`)
            if (soundRef.current && !shownOnDevice) playChime(row.kind)
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'squad_members', filter: `squad_id=eq.${squadId}` }, () => {
            load(client, squadId).catch(() => {})
          })
          .subscribe()
        setLinked((count) => count + 1)
      } catch (problem) {
        if (live) setError(navigator.onLine === false ? OFFLINE : friendly(problem))
      }
    }
    start()
    return () => {
      live = false
      if (channel) client.removeChannel(channel)
    }
    // `reconnect` re-runs this after the device comes back online, which also reloads missed friend updates.
  }, [config, squadId, load, reconnect])

  useEffect(() => {
    if (!linked || !sharing) return
    flush()
    scheduleStats()
  }, [linked, sharing, flush, scheduleStats])

  // Push endpoints can rotate, so re-save on every connect.
  useEffect(() => {
    if (linked) registerPush()
  }, [linked, registerPush])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(timer)
  }, [toast])

  // Browsers only allow audio after a user gesture, so unlock it on the first tap or key press.
  useEffect(() => {
    soundRef.current = sound
    if (!sound) return
    const unlock = () => audioContext()?.resume().catch(() => {})
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [sound])

  // Queue new completions (even offline) and send them; stats follow after a short pause.
  useEffect(() => {
    const prev = previous.current
    previous.current = state
    latest.current = { state, date }
    if (!sharing || !squadId || !state) return
    const news = squadNews(prev, state, date)
    if (news.length) {
      writeJson(OUTBOX_KEY, [...outbox(), ...news.map((item) => ({ ...item, squad_id: squadId }))].slice(-OUTBOX_LIMIT))
      flush()
    }
    scheduleStats()
  }, [state, date, sharing, squadId, flush, scheduleStats])

  useEffect(() => () => clearTimeout(statsTimer.current), [])

  const run = async (work) => {
    setBusy(true)
    setError('')
    try {
      return await work()
    } catch (problem) {
      setError(friendly(problem))
      return null
    } finally {
      setBusy(false)
    }
  }

  const enter = (fn, params, displayName, share) =>
    run(async () => {
      const client = await connect(config)
      await signedIn(client)
      const { data, error: problem } = await client.rpc(fn, params)
      if (problem) throw problem
      pushed.current = ''
      saveSquad({ id: data.id, code: data.code, name: data.name, displayName, sharing: share })
      return true
    })

  return {
    config,
    squad,
    members,
    feed,
    userId,
    error,
    busy,
    toast,
    permission,
    push,
    sound,
    async setSound(on) {
      localStorage.setItem(SOUND_KEY, on ? 'on' : 'off')
      setSoundState(on)
      if (!on) return
      await audioContext()?.resume().catch(() => {})
      playChime('plan')
    },
    dismissToast: () => setToast(null),
    saveConfig(url, key) {
      const problem = configProblem(url, key)
      if (problem) {
        setError(problem)
        return false
      }
      const value = { url: url.trim().replace(/\/+$/, ''), key: key.trim() }
      writeJson(CONFIG_KEY, value)
      setConfig(value)
      setError('')
      return true
    },
    forgetConfig() {
      writeJson(CONFIG_KEY, null)
      setConfig(envConfig())
    },
    create: (squadName, displayName, share) => enter('create_squad', { squad_name: squadName, member_name: displayName, share }, displayName, share),
    join: (code, displayName, share) => enter('join_squad', { invite: code, member_name: displayName, share }, displayName, share),
    setSharing: (on) =>
      run(async () => {
        const client = clientRef.current
        if (!client) throw new Error('Not connected to the squad yet.')
        const { error: problem } = await client
          .from('squad_members')
          .update({ sharing: on, stats: on ? squadStats(state, date) : {} })
          .eq('squad_id', squadId)
          .eq('user_id', userId)
        if (problem) throw problem
        pushed.current = ''
        if (!on) dropFromOutbox((item) => item.squad_id !== squadId)
        saveSquad({ ...squad, sharing: on })
        await load(client, squadId)
      }),
    leave: () =>
      run(async () => {
        const client = clientRef.current
        if (client && userId) {
          const { error: problem } = await client.from('squad_members').delete().eq('squad_id', squadId).eq('user_id', userId)
          if (problem) throw problem
        }
        dropFromOutbox((item) => item.squad_id !== squadId)
        saveSquad(null)
        membersRef.current = []
        setMembers([])
        setFeed([])
      }),
    async enableNotifications() {
      if (!('Notification' in window)) return
      const result = await Notification.requestPermission()
      setPermission(result)
      if (result === 'granted') await registerPush()
    },
  }
}
