# Stage 6 — Polish + Launch (OC-HUB) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the finished app into something the whole Organizing Unit can install and keep up to date: a real app icon, a signed release APK with version numbers, an in-app "update available" banner with a public download link, the web version live on Vercel for iPhone users, a final design and code review, everything merged into `main`, and a pilot guide.

**Architecture:** Signing and versioning live in GitHub Actions (a keystore made once on this PC, stored as repo secrets; `github.run_number` is the version code for both the APK and the web bundle). Releases are published to a public Supabase Storage bucket `releases` as `oc-hub.apk` plus `latest.json`; the app reads `latest.json` to offer updates, and the website's sign-in page links to the APK. The web build is deployed to Vercel with the prod Supabase env vars and a web manifest so iPhones can "Add to Home Screen".

**How an update reaches phones:** push to `main` → CI builds and signs `app-release.apk` (version `1.0.<run>`) → `publish-release.mjs` uploads it as `releases/oc-hub.apk` and writes `latest.json` → every installed OC-HUB checks `latest.json` on open and when brought back to the foreground → if it's newer than itself, a banner shows "New version 1.0.<n> · Download" → tap → the APK downloads → Android asks "Update this app?" → Install. Data and sign-in are kept. The website never needs updating by hand: `vercel --prod` replaces it for everyone. Optional nudge: an executive can send an announcement ("Update OC-HUB") which arrives as a push.

**Tech Stack:** React 19 + Vite 8 + Tailwind v4, Capacitor 7 (Android), GitHub Actions, Supabase (Storage + CLI), Vercel CLI, node-forge (one-off keystore), sharp + @capacitor/assets (icons).

**Spec:** `docs/superpowers/specs/2026-10-06-media-hub-design.md` (§3 platform, §10 testing/pilot, §11 setup notes).

## Global Constraints

- Brand: navy `#171032`, Organizing Unit yellow `#FBDB01`; duty-wallet world per `.impeccable/surfaces/src-app-tsx.md`.
- App id stays `org.rcf.mediahub`; web build is the same build as the APK (spec §3).
- On the web version the OBS tab only shows a note (browsers block ws:// from https) — keep it, add the app download link.
- Never commit secrets: keystore, its password, `.env*`, service-account files stay out of git (`.gitignore` already covers `*.keystore`, `*.jks`; add `*.p12`).
- Commits as Aniekan Victory, **no** Claude attribution / Co-Authored-By lines.
- Never seed or test-write against prod. Prod changes = migrations, storage uploads of release files, Vercel deploy.
- Deploy rule: push first, then `vercel --prod`.
- Tests: `npx vitest run --project unit` for UI, full `npm test` before merging. The PC is slow — keep `maxWorkers: 2`.

## Review Focus

1. **Release APK installed over the old debug APK** — Android refuses ("App not installed") because the signature differs. Expected: the pilot guide and the release notes tell people to uninstall the old test app once; after that, updates install in place.
2. **`latest.json` missing, malformed, or the phone offline** — no banner, no crash, no console spam. Pinned by `appUpdate.test.ts` (Task 3).
3. **Local/dev builds with no build number** — never nag to update. Pinned by `appUpdate.test.ts` (`current = 0`).
4. **Refreshing a deep link on Vercel** (e.g. `/roster/attendance/<id>`) — must load the app, not a 404. Checked in Task 4 against the live URL.
5. **iPhone notch and home bar** in Safari standalone mode — header/tab bar respect safe areas; checked at 375×812 in Task 4.

---

### Task 1: App identity — icon, splash, web head

The APK still has the default Capacitor icon and the page has no favicon and a wrong theme colour.

**Files:**
- Create: `assets/icon.svg` (source art), `scripts/make-icons.mjs`
- Generated (committed): `assets/icon-only.png`, `assets/icon-foreground.png`, `assets/icon-background.png`, `assets/splash.png`, `assets/splash-dark.png`, `android/app/src/main/res/mipmap-*/*`, `android/app/src/main/res/drawable*/splash.png`, `public/icons/*`, `public/manifest.webmanifest`, `public/favicon.svg`
- Modify: `index.html`, `package.json` (devDeps `@capacitor/assets`, `sharp`)

- [ ] **Step 1: Branch.** `git switch -c stage-6-launch` (from `stage-5-obs`, which already contains stages 1–5).
- [ ] **Step 1b: Rename the app to OC-HUB** (app id `org.rcf.mediahub` stays, so it's still the same app to Android). Change every user-facing "RCF Media" / "RCF Media Hub" to "OC-HUB": `capacitor.config.ts` `appName`, `android/app/src/main/res/values/strings.xml` (`app_name`, `title_activity_main`), `index.html` `<title>`, `AuthLayout.tsx` coupon tag, `ObsPage.tsx` blocked notice ("works in the OC-HUB Android app"), WhatsApp headers in `power/calc.ts`, `roster/shuffle.ts`, `announcements/format.ts` (and their tests), PDF footer in `power/report.ts`, push fallback title in `lib/push.ts`, test-notification title in `supabase/functions/send-reminders/index.ts` (redeploy to dev + prod), mock-obs comments, `package.json` name `oc-hub`. The RCF FUTA wordmark in the header stays — OC-HUB is the app, RCF FUTA is the fellowship. Run `npx vitest run --project unit --project functions` → green.
- [ ] **Step 2: Draw `assets/icon.svg`** (1024×1024): navy `#171032` rounded field, a yellow `#FBDB01` duty coupon (ticket shape with a perforation notch on each side) carrying "OC" in heavy condensed type in navy, with a small "HUB" in Martian-Mono-style caps under it. Keep the art inside the central 66% (adaptive-icon safe zone).
- [ ] **Step 3: Write `scripts/make-icons.mjs`** — renders the PNG sources with sharp:

```js
// Renders the app icon sources that @capacitor/assets turns into Android + web icons.
import sharp from 'sharp'
import { readFile } from 'node:fs/promises'

const NAVY = '#171032'
const svg = await readFile('assets/icon.svg')
const transparent = svg.toString().replace(/<rect[^>]*data-bg[^>]*\/>/, '') // the art without its background rect

await sharp(svg).resize(1024, 1024).png().toFile('assets/icon-only.png')
await sharp(Buffer.from(transparent)).resize(1024, 1024).png().toFile('assets/icon-foreground.png')
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: NAVY } }).png().toFile('assets/icon-background.png')
for (const name of ['splash', 'splash-dark']) {
  const mark = await sharp(Buffer.from(transparent)).resize(900, 900).png().toBuffer()
  await sharp({ create: { width: 2732, height: 2732, channels: 4, background: NAVY } })
    .composite([{ input: mark, gravity: 'center' }]).png().toFile(`assets/${name}.png`)
}
console.log('icon sources written to assets/')
```

  (The background `<rect>` in `icon.svg` carries a `data-bg` attribute so the script can strip it.)
- [ ] **Step 4: Generate.**

```bash
npm i -D @capacitor/assets sharp
node scripts/make-icons.mjs
npx @capacitor/assets generate --android --pwa --iconBackgroundColor "#171032" --splashBackgroundColor "#171032" --pwaManifestPath public/manifest.webmanifest --assetPath assets
```

  Expected: mipmap folders updated, `public/icons/` + `public/manifest.webmanifest` written. Copy `assets/icon.svg` to `public/favicon.svg`.
- [ ] **Step 5: Fix the manifest** — set `"name": "OC-HUB"`, `"short_name": "OC-HUB"`, `"start_url": "/"`, `"display": "standalone"`, `"background_color": "#171032"`, `"theme_color": "#171032"`.
- [ ] **Step 6: `index.html` head** — replace the theme colour and add icons:

```html
<meta name="theme-color" content="#171032" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="apple-touch-icon" href="/icons/icon-512.webp" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="apple-mobile-web-app-title" content="OC-HUB" />
<meta name="description" content="Duty roster, generator log, announcements and OBS remote for the RCF FUTA Organizing Unit." />
```

  (Use whatever 512 px filename `@capacitor/assets` actually wrote; iOS prefers PNG for the touch icon — if only webp exists, add a 180 px PNG via sharp in the script.)
- [ ] **Step 7: Verify.** `npm run build` passes; preview `rcf-web`, `read_network_requests` shows `favicon.svg` and `manifest.webmanifest` 200; screenshot the icon at 1:1 and at 48 px to check it reads small.
- [ ] **Step 8: Commit** `feat(brand): app icon, splash and web manifest`.

### Task 2: Signed release APK with version numbers

**Files:**
- Create: `scripts/make-keystore.mjs`
- Modify: `android/app/build.gradle`, `.github/workflows/android.yml`, `.gitignore` (`*.p12`)

**Interfaces:**
- Produces: CI env `BUILD_NUMBER` (= `github.run_number`) → gradle `versionCode`, `versionName "1.0.<n>"`, and Vite `VITE_BUILD_NUMBER`. Artifact name `oc-hub-apk` containing `app-release.apk`. Repo secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`.

- [ ] **Step 1: Keystore script** (no Java on this PC, so node-forge writes a PKCS12 keystore that Android's build tools accept):

```js
// One-off: makes the release signing key. Refuses to overwrite — losing this key means
// every phone must uninstall the app to take an update, so back the folder up.
import forge from 'node-forge'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) throw new Error('usage: node scripts/make-keystore.mjs <output-folder outside the repo>')
const file = join(dir, 'rcf-release.p12')
if (existsSync(file)) throw new Error(`${file} already exists — not overwriting the release key`)
mkdirSync(dir, { recursive: true })

const alias = 'rcf-media'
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
writeFileSync(join(dir, 'README.txt'), 'OC-HUB release signing key. Keep a backup (e.g. Google Drive). Without it, updates cannot install over the existing app.\n')
console.log(`release key written to ${dir} (password in password.txt — not printed)`)
```

- [ ] **Step 2: Make the key and set secrets** (values go through files/stdin, never printed):

```bash
npm i --no-save node-forge
node scripts/make-keystore.mjs "C:/Users/BUY-PC COMPUTERS/Documents/rcf-release-key"
gh secret set ANDROID_KEYSTORE_B64 < "C:/Users/BUY-PC COMPUTERS/Documents/rcf-release-key/keystore.b64"
gh secret set ANDROID_KEYSTORE_PASSWORD < "C:/Users/BUY-PC COMPUTERS/Documents/rcf-release-key/password.txt"
gh secret set ANDROID_KEY_ALIAS < "C:/Users/BUY-PC COMPUTERS/Documents/rcf-release-key/alias.txt"
```

  Then delete `keystore.b64` (the `.p12` + password stay as the backup source).
- [ ] **Step 3: Gradle** — in `android/app/build.gradle`:

```groovy
    defaultConfig {
        ...
        def build = Integer.parseInt(System.getenv('BUILD_NUMBER') ?: '1')
        versionCode build
        versionName "1.0.${build}"
        ...
    }
    signingConfigs {
        release {
            def ks = System.getenv('ANDROID_KEYSTORE_PATH')
            if (ks) {
                storeFile file(ks)
                storeType 'pkcs12'
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias System.getenv('ANDROID_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
            }
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
            ...
        }
    }
```

- [ ] **Step 4: Workflow** — `npm run build` gets `VITE_BUILD_NUMBER: ${{ github.run_number }}`; replace the debug build + upload with:

```yaml
      - name: Add signing key
        run: printf '%s' "$KEYSTORE_B64" | base64 -d > "$RUNNER_TEMP/release.p12"
        env:
          KEYSTORE_B64: ${{ secrets.ANDROID_KEYSTORE_B64 }}

      - name: Build release APK
        working-directory: android
        run: ./gradlew assembleRelease
        env:
          BUILD_NUMBER: ${{ github.run_number }}
          ANDROID_KEYSTORE_PATH: ${{ runner.temp }}/release.p12
          ANDROID_KEYSTORE_PASSWORD: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: ${{ secrets.ANDROID_KEY_ALIAS }}

      - name: Check signature
        run: |
          APKSIGNER=$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)apksigner
          "$APKSIGNER" verify --print-certs android/app/build/outputs/apk/release/app-release.apk | grep -i "RCF FUTA Media"

      - uses: actions/upload-artifact@v4
        with:
          name: oc-hub-apk
          path: android/app/build/outputs/apk/release/app-release.apk
```

- [ ] **Step 5: Push and watch.** `git push -u origin stage-6-launch`, `gh run watch`. Expected: green; "Check signature" prints the RCF FUTA Media certificate. If gradle rejects the PKCS12, fallback: add a `workflow_dispatch`-only job that runs `keytool -importkeystore` to convert to JKS — but try PKCS12 first.
- [ ] **Step 6: Commit** `feat(android): signed release builds with version numbers` (commit before pushing in Step 5).

### Task 3: Update banner + "Get the Android app"

**Files:**
- Create: `supabase/migrations/20261008000001_releases.sql`, `src/lib/appUpdate.ts`, `src/lib/appUpdate.test.ts`, `src/ui/UpdateBanner.tsx`, `src/ui/UpdateBanner.test.tsx`, `scripts/publish-release.mjs`
- Modify: `src/features/shell/AppShell.tsx`, `src/features/auth/SignInPage.tsx`, `src/features/obs/ObsPage.tsx`

**Interfaces:**
- Consumes: `VITE_BUILD_NUMBER` (Task 2).
- Produces: `type Release = { versionCode: number; versionName: string; url: string; notes?: string }`, `BUILD_NUMBER: number`, `latestReleaseUrl(supabaseUrl: string): string`, `parseRelease(json: unknown): Release | null`, `isNewer(release: Release | null, current: number): boolean`, `fetchLatestRelease(): Promise<Release | null>`, `APK_URL: string`.

- [ ] **Step 1: Migration** — public bucket, no write policies (only the CLI/service role uploads):

```sql
-- Public download bucket for the Android app: oc-hub.apk + latest.json.
insert into storage.buckets (id, name, public)
values ('releases', 'releases', true)
on conflict (id) do nothing;
```

- [ ] **Step 2: Failing tests** — `src/lib/appUpdate.test.ts`:

```ts
import { isNewer, latestReleaseUrl, parseRelease } from './appUpdate'

const release = { versionCode: 42, versionName: '1.0.42', url: 'https://x.supabase.co/storage/v1/object/public/releases/oc-hub.apk?v=42' }

test('the manifest lives in the public releases bucket', () => {
  expect(latestReleaseUrl('https://x.supabase.co')).toBe('https://x.supabase.co/storage/v1/object/public/releases/latest.json')
})

test('a newer release is offered, the same or older is not', () => {
  expect(isNewer(release, 41)).toBe(true)
  expect(isNewer(release, 42)).toBe(false)
  expect(isNewer(release, 50)).toBe(false)
})

test('local builds without a build number never nag', () => {
  expect(isNewer(release, 0)).toBe(false)
})

test('missing or malformed manifests are ignored', () => {
  expect(isNewer(null, 41)).toBe(false)
  expect(parseRelease(null)).toBeNull()
  expect(parseRelease({ versionCode: '42', url: 'x' })).toBeNull()
  expect(parseRelease({ versionCode: 42, versionName: '1.0.42', url: 'javascript:alert(1)' })).toBeNull()
  expect(parseRelease(release)).toEqual(release)
})
```

  Run `npx vitest run src/lib/appUpdate.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement `src/lib/appUpdate.ts`:**

```ts
export interface Release { versionCode: number; versionName: string; url: string; notes?: string }

/** Set by CI (github.run_number); 0 for local builds. */
export const BUILD_NUMBER = Number(import.meta.env.VITE_BUILD_NUMBER ?? 0) || 0

const base = import.meta.env.VITE_SUPABASE_URL as string
export const APK_URL = `${base}/storage/v1/object/public/releases/oc-hub.apk`

export function latestReleaseUrl(supabaseUrl: string) {
  return `${supabaseUrl}/storage/v1/object/public/releases/latest.json`
}

export function parseRelease(json: unknown): Release | null {
  if (!json || typeof json !== 'object') return null
  const r = json as Record<string, unknown>
  if (!Number.isInteger(r.versionCode) || typeof r.versionName !== 'string' || typeof r.url !== 'string') return null
  if (!r.url.startsWith('https://')) return null
  return { versionCode: r.versionCode as number, versionName: r.versionName, url: r.url, ...(typeof r.notes === 'string' ? { notes: r.notes } : {}) }
}

export function isNewer(release: Release | null, current: number) {
  return !!release && current > 0 && release.versionCode > current
}

export async function fetchLatestRelease(): Promise<Release | null> {
  try {
    const res = await fetch(latestReleaseUrl(base), { cache: 'no-store' })
    return res.ok ? parseRelease(await res.json()) : null
  } catch {
    return null
  }
}
```

  Run the test → PASS.
- [ ] **Step 4: Failing banner test** — `src/ui/UpdateBanner.test.tsx`: mock `../lib/appUpdate` (`fetchLatestRelease` resolves a v42 release, `BUILD_NUMBER` 41, real `isNewer`) and `@capacitor/core` (`isNativePlatform: () => true`); expect a link named `Download 1.0.42` with the release url; with `isNativePlatform` false or `BUILD_NUMBER` 42, expect nothing rendered; a "Later" button hides it.
- [ ] **Step 5: Implement `src/ui/UpdateBanner.tsx`** — native only; fetch on mount and again whenever the app comes back to the foreground (`visibilitychange` → visible, at most once every 30 min) so people see an update without restarting; a slim yellow coupon strip under the header: "New version 1.0.42 · Download" (an `<a href={release.url}>` — Capacitor hands non-app URLs to the system browser, which downloads the APK) and a "Later" text button that hides it for the session. Mount it in `AppShell` right after `<PushBanner />`. Run banner test → PASS.
- [ ] **Step 6: Web download links** — `SignInPage.tsx`: when `!Capacitor.isNativePlatform()`, under the sign-up link add `On Android? <a href={APK_URL}>Get the app</a>`. `ObsPage.tsx` blocked notice: add the same link. Add a test to the existing SignInPage test file asserting the link's href is `APK_URL` on web.
- [ ] **Step 7: `scripts/publish-release.mjs`** — `node scripts/publish-release.mjs <path-to-app-release.apk> <runNumber> ["notes"]`: writes `latest.json` `{ versionCode, versionName: "1.0.<n>", url: APK_URL + "?v=<n>", notes }` to a temp folder, then shells out to `npx supabase storage cp <apk> ss:///releases/oc-hub.apk --linked --experimental` and the same for `latest.json` (overwrite allowed). It must refuse unless the linked project ref (`supabase/.temp/project-ref`) is the prod ref `jmyhfaawqxeucbgdflnx`, and print what it uploaded.
- [ ] **Step 8:** `npx vitest run --project unit` all green; commit `feat(updates): in-app update banner and public APK download`.
- [ ] **Step 9: Migration to dev and prod** the same way as earlier stages (`supabase db push` against each project; confirm with `supabase migration list`).

### Task 4: Web version live on Vercel

**Files:** `.vercel/` (git-ignored, created by link). No source changes expected; fixes found here go into the owning file.

- [ ] **Step 1: Link.** `vercel link --yes --project oc-hub` from the project folder.
- [ ] **Step 2: Env vars** from `.env.local` (prod), piped so values are never printed:

```bash
node -e "const v=require('fs').readFileSync('.env.local','utf8').match(/^VITE_SUPABASE_URL=(.*)$/m)[1].trim();process.stdout.write(v)" | vercel env add VITE_SUPABASE_URL production
node -e "const v=require('fs').readFileSync('.env.local','utf8').match(/^VITE_SUPABASE_ANON_KEY=(.*)$/m)[1].trim();process.stdout.write(v)" | vercel env add VITE_SUPABASE_ANON_KEY production
```

  (`VITE_BUILD_NUMBER` stays unset on web → 0 → no update banner.)
- [ ] **Step 3: Push, then deploy:** `git push`, `vercel --prod`. Note the production URL.
- [ ] **Step 4: Verify on the live URL** in the browser pane:
  - sign-in page renders with the brand, favicon, "Get the app" link (HEAD on `APK_URL` → 200 once Task 7 has published; 400/404 before is expected).
  - Open `/roster/attendance/does-not-exist` directly → app loads (Review Focus 4).
  - OBS tab while signed out redirects to sign-in; the https notice copy is checked in Task 7 after sign-in on prod by Aniekan (no test accounts on prod).
  - `resize_window` 375×812: header/tab bar clear of the notch (Review Focus 5); no horizontal overflow (`document.documentElement.scrollWidth <= innerWidth`).
  - Console free of errors; `manifest.webmanifest` 200.
- [ ] **Step 5:** If a short alias is free, `vercel alias set <deployment-url> oc-hub.vercel.app`; otherwise keep the default.

### Task 5: Design finish review + DESIGN.md

- [ ] **Step 1:** Run `npx impeccable detect --json src` — must be clean.
- [ ] **Step 2:** Dispatch the `impeccable-finish-reviewer` agent with the contract `.impeccable/surfaces/src-app-tsx.md`, `PRODUCT.md`, and screenshots of every screen taken on `rcf-devtest` (seeded dev accounts; admin, executive, organizer views at 360×800): Home, OBS (connected to `npm run mock-obs`), Power + forms + summary, Roster + manage + attendance + reminders, Announcements + compose, Admin, sign-in/sign-up/status. Ask for an ordered list of material fixes only.
- [ ] **Step 3:** Apply each material fix in its owning component; run `npx vitest run --project unit` after each group; re-screenshot the changed screens.
- [ ] **Step 4:** Dispatch `impeccable-documenter` to write `DESIGN.md` from the shipped code.
- [ ] **Step 5:** Commit `style: finish-review fixes` and `docs: DESIGN.md`.

### Task 6: Whole-branch code review

- [ ] **Step 1:** Dispatch a fresh reviewer (most capable model) over `git diff main...stage-6-launch` with the spec and this plan. Brief: correctness, RLS holes (every table: who can read/write), secrets in the repo (`git log -p | grep` for keys), error handling on flaky networks, Lagos-time edge cases (Sunday rollover at midnight), and the Review Focus list. Commit messages: no Claude attribution.
- [ ] **Step 2:** Fix every confirmed issue with a test first where it's code; DB fixes as a new migration (never edit applied ones) pushed to dev, DB tests run, then prod.
- [ ] **Step 3:** Full `npm test` green; commit `fix: review findings`.

### Task 7: Merge, release, deploy, pilot guide

**Files:** Create `docs/pilot.md`; modify `PROGRESS.md`.

- [ ] **Step 1: Merge.** `git switch main && git merge --ff-only stage-6-launch && git push origin main`. (All stage branches are ancestors, so this is a fast-forward.) CI builds the release APK from `main`.
- [ ] **Step 2: Publish the release.** `gh run download <run-id> -n oc-hub-apk -D dist-apk`, then `node scripts/publish-release.mjs dist-apk/app-release.apk <run-number> "First release"` (with the CLI linked to prod; relink to dev afterwards). Verify `curl -sI <APK_URL>` → 200 and `latest.json` content. Copy the APK to `Downloads/oc-hub.apk`.
- [ ] **Step 3: Deploy web** from `main`: `vercel --prod`; re-check the sign-in page "Get the app" link downloads.
- [ ] **Step 4: `docs/pilot.md`** — one page for the 2–3 pilot organizers and Aniekan: install (uninstall the old test app first; allow "install unknown apps"), sign up, what to try during a Monday or Wednesday service (next duty, can't-make-it, generator start/stop by the Power person, attendance by an executive, OBS remote on the church Wi-Fi), how to report problems (WhatsApp screenshot to Aniekan), and the OBS laptop checklist (OBS 28+, WebSocket on with a password, fixed IP).
- [ ] **Step 5: `PROGRESS.md`** — Stage 6 Done (pilot pending), add release/deploy notes: how to cut a release (push to main → download artifact → `publish-release.mjs`), where the key backup lives, the Vercel URL.
- [ ] **Step 6:** Commit `docs: pilot guide and progress after stage 6`, push, `vercel --prod` once more if anything web-facing changed.
