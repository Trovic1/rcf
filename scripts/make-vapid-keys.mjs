// One-time setup for reminders on the website (iPhone etc.): makes the Web Push (VAPID) key pair and stores it
// as secrets on the PRODUCTION Supabase project, where the send-reminders function reads it.
// A copy is kept in vapid-keys.local.json (git-ignored): back it up. Making new keys later would switch off
// every phone that already turned reminders on, so this refuses to run twice unless you pass --force.
// usage: node scripts/make-vapid-keys.mjs [--force]
import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { webcrypto } from 'node:crypto'

const PROD_REF = 'jmyhfaawqxeucbgdflnx'
const SUBJECT = 'https://oc-hub-futa.vercel.app'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const saved = join(root, 'vapid-keys.local.json')

if (existsSync(saved) && !process.argv.includes('--force')) {
  console.error(`Keys already made (${saved}). Making new ones would switch off reminders on every phone that has them.`)
  console.error('If you really need new keys, run again with --force.')
  process.exit(1)
}

const b64url = (bytes) => Buffer.from(bytes).toString('base64url')
const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const publicKey = b64url(new Uint8Array(await webcrypto.subtle.exportKey('raw', pair.publicKey)))
const privateKey = (await webcrypto.subtle.exportKey('jwk', pair.privateKey)).d

writeFileSync(saved, JSON.stringify({ publicKey, privateKey, subject: SUBJECT, made: new Date().toISOString() }, null, 2))
console.log(`Saved a copy in ${saved} (keep it private; back it up).`)

const res = spawnSync('npx', ['supabase', 'secrets', 'set',
  `VAPID_PUBLIC_KEY=${publicKey}`, `VAPID_PRIVATE_KEY=${privateKey}`, `VAPID_SUBJECT=${SUBJECT}`, `--remote=${PROD_REF}`,
], { stdio: 'inherit', shell: true })
if (res.status !== 0) {
  console.error('\nCould not set the secrets automatically. In the Supabase dashboard open the rcf-media project →')
  console.error('Edge Functions → Secrets, and add VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT from vapid-keys.local.json.')
  process.exit(1)
}
console.log('\nDone: website reminders are switched on for the live project.')
