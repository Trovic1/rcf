export interface Release { versionCode: number; versionName: string; url: string; notes?: string }

/** Set by CI (github.run_number); 0 for local builds, which never offer updates. */
export const BUILD_NUMBER = Number(import.meta.env.VITE_BUILD_NUMBER ?? 0) || 0

const base = import.meta.env.VITE_SUPABASE_URL as string
/** Stable public link to the newest Android app. */
// ?download= makes the server send Content-Disposition: attachment; Android's downloader can stall without it
export const APK_URL = `${base}/storage/v1/object/public/releases/oc-hub.apk?download=oc-hub.apk`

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
