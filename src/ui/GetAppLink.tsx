import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { APK_URL, fetchLatestRelease } from '../lib/appUpdate'

/**
 * Website only: a direct link to the newest Android app. It points at the newest version's own file
 * (downloaded as e.g. OC-HUB-2.0.65.apk); until that is known it uses the fixed "newest app" link.
 */
export default function GetAppLink({ className = 'inline-block' }: { className?: string }) {
  const native = Capacitor.isNativePlatform()
  const [href, setHref] = useState(APK_URL)
  useEffect(() => {
    if (native) return
    let live = true
    void fetchLatestRelease().then((r) => { if (live && r) setHref(r.url) })
    return () => { live = false }
  }, [native])
  if (native) return null
  return <a className={`py-2 font-semibold text-carbon underline ${className}`} href={href}>Get the Android app</a>
}
