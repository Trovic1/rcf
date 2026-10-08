// One-off: makes the release signing key. Refuses to overwrite — losing this key means
// every phone must uninstall the app to take an update, so back the folder up.
// usage: node scripts/make-keystore.mjs <output-folder outside the repo>
import forge from 'node-forge'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) throw new Error('usage: node scripts/make-keystore.mjs <output-folder outside the repo>')
const file = join(dir, 'oc-hub-release.p12')
if (existsSync(file)) throw new Error(`${file} already exists — not overwriting the release key`)
mkdirSync(dir, { recursive: true })

const alias = 'oc-hub'
const password = randomBytes(18).toString('base64url')
const keys = forge.pki.rsa.generateKeyPair(2048)
const cert = forge.pki.createCertificate()
cert.publicKey = keys.publicKey
cert.serialNumber = '01' + randomBytes(8).toString('hex')
cert.validity.notBefore = new Date()
cert.validity.notAfter = new Date(Date.now() + 30 * 365.25 * 864e5)
const subject = [{ name: 'commonName', value: 'RCF FUTA Media' }, { name: 'organizationName', value: 'RCF FUTA' }, { name: 'countryName', value: 'NG' }]
cert.setSubject(subject)
cert.setIssuer(subject)
cert.sign(keys.privateKey, forge.md.sha256.create())

const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password, { algorithm: '3des', friendlyName: alias, generateLocalKeyId: true })
const der = Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary')
writeFileSync(file, der)
writeFileSync(join(dir, 'keystore.b64'), der.toString('base64'))
writeFileSync(join(dir, 'password.txt'), password)
writeFileSync(join(dir, 'alias.txt'), alias)
writeFileSync(join(dir, 'README.txt'), 'OC-HUB release signing key (oc-hub-release.p12, password in password.txt, alias in alias.txt).\nKeep a backup (e.g. Google Drive). Without it, updates cannot install over the existing app.\n')
console.log(`release key written to ${dir} (password in password.txt, not printed)`)
