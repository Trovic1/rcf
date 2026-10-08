// Publishes an Android release to the public `releases` bucket on PRODUCTION:
// uploads the APK as oc-hub.apk and writes latest.json, which installed apps read to offer the update.
// usage: node scripts/publish-release.mjs <app-release.apk> <ci-run-number> ["what's new"]
import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

const PROD_REF = 'jmyhfaawqxeucbgdflnx'
const [apk, run, notes] = process.argv.slice(2)
const versionCode = Number(run)
if (!apk || !existsSync(apk) || !Number.isInteger(versionCode) || versionCode < 1) {
  throw new Error('usage: node scripts/publish-release.mjs <app-release.apk> <ci-run-number> ["what\'s new"]')
}

const apkUrl = `https://${PROD_REF}.supabase.co/storage/v1/object/public/releases/oc-hub.apk`
const latest = { versionCode, versionName: `1.0.${versionCode}`, url: `${apkUrl}?download=oc-hub.apk&v=${versionCode}`, ...(notes ? { notes } : {}) }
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

// the APK first, so latest.json never points at a file that isn't there yet
upload(apk, 'oc-hub.apk', 'application/vnd.android.package-archive')
upload(latestFile, 'latest.json', 'application/json')
console.log(`published ${latest.versionName}\n  ${apkUrl}\n  ${apkUrl.replace('oc-hub.apk', 'latest.json')}`)
