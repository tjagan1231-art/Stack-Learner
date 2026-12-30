// @ts-nocheck -- runs on Supabase's Deno runtime, which the editor's Node type checker does not know.
// Supabase Edge Function "squad-push": a Database Webhook calls it for every new squad_events row,
// and it sends an encrypted Web Push alert to every other squad member's devices.
// Web Push (RFC 8291 encryption + RFC 8292 VAPID) is done with WebCrypto, so there are no dependencies to trust.
import { createClient } from 'npm:@supabase/supabase-js@2'

const PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
const SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:squad@example.com'
const PUSH_SECRET = Deno.env.get('PUSH_SECRET') ?? ''
// Only real push services; a member cannot make this function call arbitrary URLs.
const PUSH_HOST = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\//
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

const encoder = new TextEncoder()
const fromB64 = (text: string) => {
  const base = text.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base + '='.repeat((4 - (base.length % 4)) % 4)), (c) => c.charCodeAt(0))
}
const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}
const hmac = async (key: Uint8Array, data: Uint8Array) =>
  new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data))

function sameSecret(given: string | null) {
  if (!PUSH_SECRET || !given || given.length !== PUSH_SECRET.length) return false
  let diff = 0
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ PUSH_SECRET.charCodeAt(i)
  return diff === 0
}

let signingKey: CryptoKey | null = null
async function vapidAuthorization(endpoint: string) {
  if (!signingKey) {
    const pub = fromB64(PUBLIC_KEY)
    signingKey = await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', d: PRIVATE_KEY, x: toB64(pub.slice(1, 33)), y: toB64(pub.slice(33, 65)) },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign'],
    )
  }
  const header = toB64(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = toB64(encoder.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })))
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signingKey, encoder.encode(`${header}.${claims}`)))
  return `vapid t=${header}.${claims}.${toB64(signature)}, k=${PUBLIC_KEY}`
}

// RFC 8291 "aes128gcm": only the receiving device can read the alert, not the push service.
async function encrypt(payload: Uint8Array, p256dh: string, authSecret: string) {
  const devicePublic = fromB64(p256dh)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const local = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
  const localPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey))
  const deviceKey = await crypto.subtle.importKey('raw', devicePublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: deviceKey }, local.privateKey, 256))
  const one = new Uint8Array([1])
  const prkKey = await hmac(fromB64(authSecret), shared)
  const ikm = await hmac(prkKey, concat(encoder.encode('WebPush: info\0'), devicePublic, localPublic, one))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, concat(encoder.encode('Content-Encoding: aes128gcm\0'), one))).slice(0, 16)
  const nonce = (await hmac(prk, concat(encoder.encode('Content-Encoding: nonce\0'), one))).slice(0, 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(payload, new Uint8Array([2]))))
  const header = new Uint8Array(21)
  header.set(salt)
  new DataView(header.buffer).setUint32(16, 4096)
  header[20] = localPublic.length
  return concat(header, localPublic, cipher)
}

type Subscription = { endpoint: string; p256dh: string; auth_key: string }

async function send(subscription: Subscription, payload: Uint8Array) {
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(subscription.endpoint),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      // High urgency wakes a sleeping Android phone; the alert waits up to 12 hours if the phone is off.
      // No Topic header: every activity is kept and delivered, even if several queue up while a phone is offline.
      Urgency: 'high',
      TTL: '43200',
    },
    body: await encrypt(payload, subscription.p256dh, subscription.auth_key),
  })
  await response.body?.cancel()
  return response.status
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (request.method === 'GET') return Response.json({ publicKey: PUBLIC_KEY || null }, { headers: CORS })
  if (request.method !== 'POST' || !sameSecret(request.headers.get('x-push-secret'))) return new Response('Forbidden', { status: 403 })
  if (!PUBLIC_KEY || !PRIVATE_KEY) return new Response('VAPID keys are not set', { status: 500 })

  const { type, table, record } = await request.json()
  if (type !== 'INSERT' || table !== 'squad_events' || !record?.squad_id) return new Response('Ignored')

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: members, error } = await db.from('squad_members').select('user_id, display_name, sharing').eq('squad_id', record.squad_id)
  if (error) return new Response(error.message, { status: 500 })
  const author = members.find((member) => member.user_id === record.user_id)
  if (!author?.sharing) return new Response('Author is not sharing')
  const friends = members.filter((member) => member.user_id !== record.user_id).map((member) => member.user_id)
  if (!friends.length) return new Response('No friends to notify')

  const { data: subscriptions, error: subError } = await db.from('squad_push').select('endpoint, p256dh, auth_key').in('user_id', friends)
  if (subError) return new Response(subError.message, { status: 500 })

  // A tag per activity, so each one is its own notification. The open app uses the same tag, so one activity
  // never shows twice on a device.
  const payload = encoder.encode(
    JSON.stringify({ title: 'Squad update', body: `${author.display_name} ${record.title}`, tag: `squad-event-${record.id}`, kind: record.kind }),
  )
  const gone: string[] = []
  await Promise.all(
    (subscriptions as Subscription[]).filter((item) => PUSH_HOST.test(item.endpoint)).map(async (item) => {
      try {
        const status = await send(item, payload)
        if (status === 404 || status === 410) gone.push(item.endpoint)
        else if (status >= 400) console.error('push failed', status, new URL(item.endpoint).host)
      } catch (problem) {
        console.error('push error', problem)
      }
    }),
  )
  if (gone.length) await db.from('squad_push').delete().in('endpoint', gone)
  return Response.json({ sent: subscriptions.length - gone.length })
})
