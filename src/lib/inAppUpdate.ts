// Updating the Android app from inside OC-HUB: download the new APK into the app's cache, then hand it to
// Android's installer (the person taps "Update"). Android never lets a sideloaded app update silently; the
// first time, it asks once to allow OC-HUB to install updates.
import { Capacitor } from '@capacitor/core'

const APK_MIME = 'application/vnd.android.package-archive'

export function canUpdateInApp(): boolean {
  return Capacitor.getPlatform() === 'android'
}

/** Downloads the update (reporting 0–1 progress when the size is known) and opens Android's installer. */
export async function downloadAndInstall(url: string, onProgress: (fraction: number | null) => void): Promise<void> {
  const { Filesystem, Directory } = await import('@capacitor/filesystem')
  const listener = await Filesystem.addListener('progress', (p) => {
    onProgress(p.contentLength > 0 ? Math.min(1, p.bytes / p.contentLength) : null)
  })
  try {
    const result = await Filesystem.downloadFile({ url, path: 'oc-hub-update.apk', directory: Directory.Cache, progress: true })
    const path = result.path ?? (await Filesystem.getUri({ path: 'oc-hub-update.apk', directory: Directory.Cache })).uri
    const { FileOpener } = await import('@capawesome-team/capacitor-file-opener')
    await FileOpener.openFile({ path, mimeType: APK_MIME })
  } finally {
    await listener.remove()
  }
}
