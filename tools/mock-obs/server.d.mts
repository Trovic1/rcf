export interface MockObs {
  port: number
  state: { program: string; scenes: string[]; [key: string]: unknown }
  /** Stop answering without closing the socket (a silently dropped Wi-Fi link). */
  freeze(on: boolean): void
  close(): Promise<void>
}
export function startMockObs(opts?: { port?: number; password?: string; meterIntervalMs?: number; quiet?: boolean }): MockObs
