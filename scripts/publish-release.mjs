// Publishes an Android release to the public `releases` bucket on PRODUCTION:
// uploads the APK as oc-hub.apk and writes latest.json, which installed apps read to offer the update.
// usage: node scripts/publish-release.mjs <app-release.apk> <ci-run-number> ["what's new"]
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const PROD_REF = 'jmyhfaawqxeucbgdflnx'
const [apk, run, notes] = process.argv.slice(2)
const versionCode = Number(run)
if (!apk || !existsSync(apk) || !Number.isInteger(versionCode) || versionCode < 1) {
  throw new Error('usage: node scripts/publish-release.mjs <app-release.apk> <ci-run-number> ["what\'s new"]')
}

const base = `https://${PROD_REF}.supabase.co/storage/v1/object/public/releases`
const versioned = `oc-hub-2.0.${versionCode}.apk`
const apkUrl = `${base}/oc-hub.apk`
// the banner links to this version's own file, which is never deleted or replaced
const versionName = `2.0.${versionCode}`
// the downloaded file is named with its version (e.g. OC-HUB-2.0.65.apk), so it's easy to find in Files
const latest = { versionCode, versionName, url: `${base}/${versioned}?download=OC-HUB-${versionName}.apk`, ...(notes ? { notes } : {}) }
// beside the APK; paths stay relative because the storage CLI reads "C:\..." as a URL scheme
const latestFile = join(dirname(apk), 'latest.json')
writeFileSync(latestFile, JSON.stringify(latest, null, 2))

function storage(args) {
  return spawnSync('npx', ['supabase', 'storage', ...args, '--project-ref', PROD_REF, '--experimental'], { stdio: 'inherit', shell: true })
}

function upload(src, dst, contentType) {
  storage(['rm', `ss:///releases/${dst}`, '--yes']) // the CLI won't overwrite; a missing file is fine
  const args = ['supabase', 'storage', 'cp', `"${relative(process.cwd(), src)}"`, `ss:///releases/${dst}`, '--project-ref', PROD_REF,
    '--content-type', contentType, '--cache-control', '"max-age=60"', '--experimental']
  const res = spawnSync('npx', args, { stdio: 'inherit', shell: true })
  if (res.status !== 0) throw new Error(`upload of ${dst} failed`)
}

// this version's own file first, so latest.json never points at a file that isn't there;
// then the manifest; then the fixed "newest app" link used on the website
upload(apk, versioned, 'application/vnd.android.package-archive')
upload(latestFile, 'latest.json', 'application/json')
upload(apk, 'oc-hub.apk', 'application/vnd.android.package-archive')
console.log(`published ${latest.versionName}\n  ${apkUrl}\n  ${apkUrl.replace('oc-hub.apk', 'latest.json')}`)

// keep a copy of the newest app in the project folder (git-ignored), so the latest version is always to hand
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const localCopy = join(root, 'oc-hub-latest.apk')
copyFileSync(apk, localCopy)
writeFileSync(join(root, 'oc-hub-latest.txt'), `${latest.versionName}\n${new Date().toISOString()}\n${notes ?? ''}\n`)
console.log(`  saved a copy as ${localCopy} (${latest.versionName})`)
