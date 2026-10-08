import { APK_URL, isNewer, latestReleaseUrl, parseRelease } from './appUpdate'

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
  expect(parseRelease('nope')).toBeNull()
  expect(parseRelease({ versionCode: '42', versionName: '1.0.42', url: release.url })).toBeNull()
  expect(parseRelease({ versionCode: 42, versionName: '1.0.42', url: 'javascript:alert(1)' })).toBeNull()
  expect(parseRelease(release)).toEqual(release)
  expect(parseRelease({ ...release, notes: 'Fixes' })).toEqual({ ...release, notes: 'Fixes' })
})

test('the download link asks for a file download, which Android needs to finish it', () => {
  expect(APK_URL).toMatch(/\/releases\/oc-hub\.apk\?download=oc-hub\.apk$/)
})
