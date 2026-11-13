import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Download } from 'lucide-react'
import { canUpdateInApp, downloadAndInstall } from '../lib/inAppUpdate'
import { BUILD_NUMBER, fetchLatestRelease, isNewer, type Release } from '../lib/appUpdate'

const RECHECK_MS = 30 * 60_000

/** In the Android app: offers the newer APK when one has been published. Checks on open and on return to the app. */
export default function UpdateBanner() {
  const [release, setRelease] = useState<Release | null>(null)
  const [later, setLater] = useState(false)
  // in-app update: null = not started, a number = download progress (0–1), 'opening' = installer shown
  const [progress, setProgress] = useState<number | null | 'opening'>(null)
  const [downloading, setDownloading] = useState(false)
  const [failed, setFailed] = useState(false)
  const lastCheck = useRef(0)

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let alive = true
    const check = () => {
      if (Date.now() - lastCheck.current < RECHECK_MS) return
      void fetchLatestRelease().then((r) => {
        // only a successful check counts: an offline start shouldn't hold the next check back 30 minutes
        if (r) lastCheck.current = Date.now()
        if (alive && r) setRelease(r)
      })
    }
    const onVisible = () => document.visibilityState === 'visible' && check()
    check()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', check)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', check)
    }
  }, [])

  async function update(url: string) {
    setDownloading(true)
    setFailed(false)
    setProgress(0)
    try {
      await downloadAndInstall(url, setProgress)
      setProgress('opening')
    } catch {
      // the download link below still works, through the browser
      setFailed(true)
    } finally {
      setDownloading(false)
    }
  }

  if (later || !release || !isNewer(release, BUILD_NUMBER)) return null
  const inApp = canUpdateInApp() && !failed
  const status = downloading
    ? typeof progress === 'number' ? `Downloading… ${Math.round(progress * 100)}%` : 'Downloading…'
    : progress === 'opening' ? 'Tap Update on the next screen.' : null
  return (
    <div role="status" className="bg-yellow text-navy">
      <div className="mx-auto flex max-w-xl items-center gap-3 px-5 py-1.5">
        <p className="min-w-0 flex-1 text-[0.9rem] font-semibold leading-snug">
          New version of OC-HUB
          {status
            ? <span className="block truncate text-[0.8rem] font-normal">{status}</span>
            : failed
              ? <span className="block text-[0.8rem] font-normal">Couldn't update inside the app. Use Download instead.</span>
              : release.notes && <span className="block truncate text-[0.8rem] font-normal">{release.notes}</span>}
        </p>
        <button className="caps h-11 shrink-0 px-3 text-[0.75rem]" onClick={() => setLater(true)}>Later</button>
        {inApp ? (
          <button className="caps flex h-11 shrink-0 items-center gap-1.5 rounded-md bg-navy px-3 text-[0.75rem] text-yellow disabled:opacity-70"
            disabled={downloading} onClick={() => void update(release.url)}>
            <Download aria-hidden="true" size={14} strokeWidth={2.5} /> {downloading ? 'Updating…' : `Update to ${release.versionName}`}
          </button>
        ) : (
          <a href={release.url} className="caps flex h-11 shrink-0 items-center gap-1.5 rounded-md bg-navy px-3 text-[0.75rem] text-yellow">
            <Download aria-hidden="true" size={14} strokeWidth={2.5} /> Download {release.versionName}
          </a>
        )}
      </div>
    </div>
  )
}
