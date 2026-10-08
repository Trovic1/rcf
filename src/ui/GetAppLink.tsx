import { Capacitor } from '@capacitor/core'
import { APK_URL } from '../lib/appUpdate'

/** Website only: a direct link to the newest Android app. */
export default function GetAppLink({ className = 'inline-block' }: { className?: string }) {
  if (Capacitor.isNativePlatform()) return null
  return <a className={`py-2 font-semibold text-carbon underline ${className}`} href={APK_URL}>Get the Android app</a>
}
