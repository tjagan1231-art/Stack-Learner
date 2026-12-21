// The one Supabase client shared by Squad and accounts: same config, same session store ('stack-squad-auth').
// supabase-js is only downloaded once something actually needs the cloud.
const CONFIG_KEY = 'stack-squad-config'
const AUTH_KEY = 'stack-squad-auth'
export const CONFIG_EVENT = 'stack-supabase-config'

export const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
export const writeJson = (key, value) => (value ? localStorage.setItem(key, JSON.stringify(value)) : localStorage.removeItem(key))

export const envConfig = () => {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  return url && key ? { url, key, fromEnv: true } : null
}

export const readConfig = () => envConfig() || readJson(CONFIG_KEY)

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

// Saves (or with null, forgets) a pasted config and tells every hook using Supabase to reconnect.
export function storeConfig(value) {
  writeJson(CONFIG_KEY, value)
  window.dispatchEvent(new Event(CONFIG_EVENT))
}

// True when this browser holds a Supabase session (anonymous Squad or an account), so it is worth connecting on start.
export const hasStoredSession = () => Boolean(localStorage.getItem(AUTH_KEY))

let cached = null
export async function connect(config) {
  if (cached?.url === config.url && cached.key === config.key) return cached.client
  const { createClient } = await import('@supabase/supabase-js')
  // PKCE puts the email-link code in ?code=, which leaves the app's #hash routes alone.
  const client = createClient(config.url, config.key, { auth: { storageKey: AUTH_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } })
  cached = { url: config.url, key: config.key, client }
  return client
}

export const isNetwork = (problem) => /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(problem?.message || String(problem))
