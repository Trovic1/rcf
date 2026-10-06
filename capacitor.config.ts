import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'org.rcf.mediahub',
  appName: 'RCF Media Hub',
  webDir: 'dist',
  server: {
    // http://localhost lets the app open ws:// connections to OBS on the church LAN (Stage 5).
    // localhost still counts as a secure context, so crypto.randomUUID and similar APIs keep working.
    androidScheme: 'http',
    cleartext: true,
  },
}

export default config
