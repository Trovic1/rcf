import { Capacitor } from '@capacitor/core'

export type ScanOutcome =
  | { kind: 'code'; text: string }
  | { kind: 'cancelled' }
  | { kind: 'preparing' }
  | { kind: 'unavailable'; message: string }

/** Whether this device can scan (the Android app; the website can't reach OBS anyway). */
export function canScan(): boolean {
  return Capacitor.isNativePlatform()
}

/**
 * Opens Google's QR scanner (part of Google Play services, so the app needs no camera permission).
 * The first time, Play services may still be downloading the scanner: we start that and say so.
 */
export async function scanQrCode(): Promise<ScanOutcome> {
  const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning')
  try {
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()
    if (!available) {
      await BarcodeScanner.installGoogleBarcodeScannerModule().catch(() => {})
      return { kind: 'preparing' }
    }
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.QrCode] })
    const text = barcodes[0]?.rawValue
    return text ? { kind: 'code', text } : { kind: 'cancelled' }
  } catch (e) {
    const message = (e as Error).message ?? ''
    if (/cancel/i.test(message)) return { kind: 'cancelled' }
    return { kind: 'unavailable', message: message || 'The scanner could not start on this phone.' }
  }
}
