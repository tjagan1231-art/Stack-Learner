// Prints the secrets for closed-app alerts. Run once: npm run push-keys
// Paste them into Supabase (Edge Functions > Secrets). Never commit or share the private key or secret.
import { Buffer } from 'node:buffer'
import { webcrypto as crypto } from 'node:crypto'

const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const raw = Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url')
const { d } = await crypto.subtle.exportKey('jwk', privateKey)
const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url')

console.log(`VAPID_PUBLIC_KEY=${raw}`)
console.log(`VAPID_PRIVATE_KEY=${d}`)
console.log(`PUSH_SECRET=${secret}`)
