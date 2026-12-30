// Optional email accounts over Supabase Auth. Pure helpers: every function takes the client, nothing here touches
// React, storage or the DOM, so it runs under node --test with a fake client.

export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (value) => value.length >= 8 },
  { id: 'letter', label: 'A letter', test: (value) => /\p{L}/u.test(value) },
  { id: 'number', label: 'A number', test: (value) => /\d/.test(value) },
  { id: 'max', label: 'No more than 72 characters', test: (value) => value.length <= 72 },
]

// Providers switched on in Supabase. Google can be added here later; the UI shows a button for each.
export const SOCIAL_PROVIDERS = []

export const passwordProblems = (password = '') => PASSWORD_RULES.filter((rule) => !rule.test(password)).map((rule) => rule.label)

export function emailProblem(email = '') {
  const value = email.trim()
  if (!value) return 'Enter your email address.'
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address, like name@example.com.'
  return ''
}

// Where email links return. The ?auth= marker tells the app which screen to show after Supabase finishes the link.
// Built from the page URL because the Vite base is relative ('./'), so the app may live under any path.
export function redirectTo(pageUrl, kind) {
  const url = new URL(pageUrl)
  url.search = `?auth=${kind}`
  url.hash = ''
  return url.href
}

export function accountOf(user) {
  if (!user) return null
  const anonymous = Boolean(user.is_anonymous)
  return {
    id: user.id,
    email: user.email || '',
    anonymous,
    // An anonymous Squad user who asked to add an email but has not clicked the link yet.
    pendingEmail: user.new_email || '',
    confirmed: Boolean(user.email_confirmed_at || user.confirmed_at),
    needsPassword: !anonymous && Boolean(user.user_metadata?.stack_password_pending),
  }
}

export const AUTH_UNREACHABLE = "You're offline. Connect to the internet to sign in; everything still works on this device."
const OFFLINE = AUTH_UNREACHABLE

export function authMessage(problem, online = true) {
  if (!problem) return ''
  const code = problem.code || ''
  const text = problem.message || String(problem)
  if (!online || problem.name === 'AuthRetryableFetchError' || /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(text)) return OFFLINE
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(text)) return 'Email or password is wrong. Check both, or reset your password.'
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(text)) return 'Confirm your email first: open the link we sent you, then sign in. You can send it again below.'
  if (problem.status === 429 || /rate.?limit|too many/i.test(code + text)) return 'Too many attempts. Wait a minute before trying again (email links are limited to a few per hour).'
  if (code === 'weak_password' || /password should/i.test(text)) return 'That password is too weak. Follow the rules shown under the password field.'
  if (code === 'user_already_exists' || code === 'email_exists' || /already (been )?registered/i.test(text)) return 'An account with this email already exists. Sign in instead, or reset the password.'
  if (code === 'same_password') return 'Choose a password different from your current one.'
  if (code === 'otp_expired' || /expired|invalid.*(link|token)/i.test(text)) return 'This email link has expired or was already used. Ask for a new one.'
  if (code === 'otp_disabled' || code === 'signup_disabled' || /signups not allowed/i.test(text)) return 'No account uses this email yet. Register first.'
  if (code === 'email_address_invalid') return 'Supabase rejected this email address. Use a real address you can open.'
  if (code === 'email_provider_disabled' || /email logins are disabled/i.test(text)) return 'Email sign-in is turned off for this project. See "Accounts and sync" in the README.'
  return text
}

async function call(work) {
  const { data, error } = await work
  if (error) throw error
  return data
}

export async function currentUser(client) {
  const { data } = await client.auth.getSession()
  return data.session?.user || null
}

// Registers an account. An anonymous Squad user is upgraded in place (same user id, so squad membership stays):
// the email is linked first and the password is set after the link is confirmed.
export async function register(client, { email, password, redirect }) {
  const user = await currentUser(client)
  if (user?.is_anonymous) {
    await call(client.auth.updateUser({ email: email.trim(), data: { stack_password_pending: true } }, { emailRedirectTo: redirect }))
    return { upgraded: true }
  }
  const data = await call(client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirect } }))
  return { upgraded: false, signedIn: Boolean(data.session) }
}

export const signIn = (client, { email, password }) => call(client.auth.signInWithPassword({ email: email.trim(), password }))

export const sendMagicLink = (client, { email, redirect }) => call(client.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirect, shouldCreateUser: false } }))

export const resendConfirmation = (client, { email, redirect }) => call(client.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: redirect } }))

export const requestReset = (client, { email, redirect }) => call(client.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect }))

export const setPassword = (client, password) => call(client.auth.updateUser({ password, data: { stack_password_pending: false } }))

// Clears this browser's session only; other devices stay signed in.
export const signOut = (client) => call(client.auth.signOut({ scope: 'local' }))

export async function deleteAccount(client) {
  await call(client.rpc('delete_my_account'))
  await client.auth.signOut({ scope: 'local' }).catch(() => {})
}

export function signInWithProvider(client, provider, redirect) {
  if (!SOCIAL_PROVIDERS.includes(provider)) throw new Error(`${provider} sign-in is not enabled.`)
  return call(client.auth.signInWithOAuth({ provider, options: { redirectTo: redirect } }))
}
