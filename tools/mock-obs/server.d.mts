export interface MockObs {
  port: number
  state: { program: string; scenes: string[]; [key: string]: unknown }
  close(): Promise<void>
}
export function startMockObs(opts?: { port?: number; password?: string; meterIntervalMs?: number; quiet?: boolean }): MockObs
