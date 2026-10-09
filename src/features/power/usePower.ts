import { useCallback, useEffect, useMemo, useState } from 'react'
import { flushQueue, pendingFor, QUEUE_EVENT, QueueError, type QueuedOp } from '../../lib/offlineQueue'
import { lagosYearMonth } from '../../ui/format'
import { executeOp, fetchMemberNames, fetchMonth, fetchOpenRun, fetchServiceInputs, fetchSettings } from './api'
import { monthSummary, serviceStatus } from './calc'
import { submitOp } from './sync'
import type { GeneratorRun, PowerLog, PowerSettings } from './types'

const EMPTY: PowerLog = { runs: [], fuel: [], maintenance: [] }

/** Loads this month's power log and performs log actions, queueing them when offline. */
export function usePower(memberId: string) {
  const { year, month } = lagosYearMonth()
  const [log, setLog] = useState<PowerLog>(EMPTY)
  const [service, setService] = useState<{ runs: GeneratorRun[]; maintenance: PowerLog['maintenance'] }>({ runs: [], maintenance: [] })
  const [openRun, setOpenRun] = useState<GeneratorRun | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [settings, setSettings] = useState<PowerSettings>({ service_interval_hours: 100, fuel_price_per_litre: null })
  const [pending, setPending] = useState(() => pendingFor(memberId))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  // kept apart from loadError so a refresh after a failed action doesn't wipe the reason
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const [l, s, o, n, st] = await Promise.all([fetchMonth(year, month), fetchServiceInputs(), fetchOpenRun(), fetchMemberNames(), fetchSettings()])
      setLog(l)
      setService(s)
      setOpenRun(o)
      setNames(n)
      setSettings(st)
      setLoadError(null)
    } catch (e) {
      setLoadError(e instanceof QueueError && e.kind === 'network' ? 'Offline: showing what this phone last loaded.' : (e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [year, month])

  const sync = useCallback(async () => {
    if (pendingFor(memberId) === 0) return
    const result = await flushQueue((op) => executeOp(op, memberId), localStorage, memberId)
    setPending(pendingFor(memberId))
    if (result.rejected.length) setActionError(result.rejected.map((r) => r.message).join(' '))
    if (result.sent) await refresh()
  }, [memberId, refresh])

  useEffect(() => {
    void sync().then(refresh)
    const onOnline = () => void sync()
    // the shell also sends queued entries (app opened, back online): keep the count and the log current
    let waiting = pendingFor(memberId)
    const onQueue = () => {
      const now = pendingFor(memberId)
      setPending(now)
      if (now < waiting) void refresh()
      waiting = now
    }
    window.addEventListener('online', onOnline)
    window.addEventListener(QUEUE_EVENT, onQueue)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener(QUEUE_EVENT, onQueue)
    }
  }, [sync, refresh, memberId])

  /** Sends an op now; without internet keeps it on the phone. Returns 'saved' or 'queued'. */
  const submit = useCallback(async (op: QueuedOp): Promise<'saved' | 'queued'> => {
    setBusy(true)
    setActionError(null)
    try {
      const outcome = await submitOp(op, memberId)
      if (outcome === 'queued') setPending(pendingFor(memberId))
      return outcome
    } catch (e) {
      setActionError((e as Error).message)
      throw e
    } finally {
      setBusy(false)
    }
  }, [memberId])

  const startRun = useCallback(async (reason: string) => {
    const now = new Date().toISOString()
    const op: QueuedOp = { id: crypto.randomUUID(), kind: 'start_run', payload: { started_at: now, reason }, queuedAt: now }
    try {
      const outcome = await submit(op)
      const local: GeneratorRun = {
        id: op.id, client_id: op.id, started_at: now, stopped_at: null, started_by: memberId, stopped_by: null, notes: null, reason, created_at: now,
      }
      setOpenRun(local)
      if (outcome === 'saved') void refresh()
    } catch {
      void refresh() // someone else may have started it: show their run
    }
  }, [submit, memberId, refresh])

  const stopRun = useCallback(async (run: GeneratorRun) => {
    const now = new Date().toISOString()
    const op: QueuedOp = { id: crypto.randomUUID(), kind: 'stop_run', payload: { run_client_id: run.client_id, stopped_at: now }, queuedAt: now }
    try {
      const outcome = await submit(op)
      setOpenRun(null)
      setLog((l) => ({ ...l, runs: [{ ...run, stopped_at: now, stopped_by: memberId }, ...l.runs.filter((r) => r.client_id !== run.client_id)] }))
      if (outcome === 'saved') void refresh()
    } catch {
      void refresh()
    }
  }, [submit, memberId, refresh])

  const summary = useMemo(() => monthSummary(log, year, month), [log, year, month])
  const serviceInfo = useMemo(
    () => serviceStatus(service.runs, service.maintenance, settings.service_interval_hours),
    [service, settings.service_interval_hours],
  )

  return { year, month, log, openRun, names, settings, summary, service: serviceInfo, pending, loading, error: actionError ?? loadError, busy, startRun, stopRun, submit, refresh }
}
