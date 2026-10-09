import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { CheckCircle2, CloudOff, Fuel, Play, Square, Trash2, Wrench, Zap, type LucideIcon } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import Coupon, { CouponField, CouponHead, Perforation } from '../../ui/Coupon'
import Field from '../../ui/Field'
import Stamp from '../../ui/Stamp'
import { elapsed, lagosDayKey, lagosTime, ticketDate } from '../../ui/format'
import { canLogPower, deleteEntry, fetchOnPowerDuty } from './api'
import { formatHours, formatNaira, monthLabel, runHours } from './calc'
import { MAINTENANCE_LABELS, type PowerLog } from './types'
import { isAdmin } from '../../lib/types'
import { usePower } from './usePower'

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

const RUN_REASONS = ['Service', 'Rehearsal', 'Meeting', 'Programme', 'Testing']

interface Entry {
  key: string
  table: 'generator_runs' | 'fuel_purchases' | 'maintenance'
  id: string
  at: string
  icon: LucideIcon
  title: string
  meta: string
  value: string
  owner: string
  createdAt: string
}

function timeline(log: PowerLog, names: Record<string, string>): Entry[] {
  const who = (id: string) => names[id] ?? 'A member'
  const entries: Entry[] = [
    ...log.runs.map((r) => ({
      key: `r${r.id}`, table: 'generator_runs' as const, id: r.id, at: r.started_at, icon: Zap,
      title: r.stopped_at ? 'Generator run' : 'Generator running',
      meta: `${lagosTime(r.started_at)}${r.stopped_at ? `–${lagosTime(r.stopped_at)}` : ''} · ${r.reason ? `${r.reason} · ` : ''}${who(r.started_by)}`,
      value: `${formatHours(runHours(r))} h`, owner: r.started_by, createdAt: r.created_at,
    })),
    ...log.fuel.map((f) => ({
      key: `f${f.id}`, table: 'fuel_purchases' as const, id: f.id, at: f.purchased_at, icon: Fuel,
      title: `Fuel · ${Number(f.litres)} L`, meta: `${lagosTime(f.purchased_at)} · bought by ${who(f.bought_by)}`,
      value: formatNaira(Number(f.cost_naira)), owner: f.created_by, createdAt: f.created_at,
    })),
    ...log.maintenance.map((m) => ({
      key: `m${m.id}`, table: 'maintenance' as const, id: m.id, at: m.done_at, icon: Wrench,
      title: MAINTENANCE_LABELS[m.kind], meta: `${lagosTime(m.done_at)} · ${who(m.created_by)}${m.notes ? ` · ${m.notes}` : ''}`,
      value: formatNaira(Number(m.cost_naira)), owner: m.created_by, createdAt: m.created_at,
    })),
  ]
  return entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

export default function PowerPage() {
  const { member } = useAuth()
  const p = usePower(member!.id)
  const now = useNow(30_000)
  const [onDuty, setOnDuty] = useState(false)
  useEffect(() => {
    fetchOnPowerDuty(member!.id).then(setOnDuty).catch(() => setOnDuty(false))
  }, [member])
  const canLog = canLogPower(member) || onDuty
  const canManage = isAdmin(member?.role)
  const [justStarted, setJustStarted] = useState(false)
  const flash = (useLocation().state as { flash?: string } | null)?.flash

  const entries = timeline(p.log, p.names)
  const days = [...new Set(entries.map((e) => lagosDayKey(e.at)))]

  // starting asks why it is going on, so the log says what the fuel was used for
  const [askingWhy, setAskingWhy] = useState(false)
  const [reason, setReason] = useState('')

  async function onStart() {
    const why = reason.trim()
    if (why.length < 2) return
    setAskingWhy(false)
    setReason('')
    await p.startRun(why)
    setJustStarted(true)
  }

  async function onStop() {
    if (!p.openRun) return
    const ran = elapsed(now - Date.parse(p.openRun.started_at))
    if (!window.confirm(`Stop the generator? It has run for ${ran}.`)) return
    setJustStarted(false)
    await p.stopRun(p.openRun)
  }

  async function onDelete(e: Entry) {
    if (!window.confirm(`Delete this entry: ${e.title}?`)) return
    try {
      await deleteEntry(e.table, e.id)
      await p.refresh()
    } catch (err) {
      window.alert((err as Error).message)
    }
  }

  const deletable = (e: Entry) => canManage || (canLog && e.owner === member!.id && now - Date.parse(e.createdAt) < 24 * 3_600_000)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3 px-1">
        <h1 className="text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Power</h1>
        <span className="carbon pb-1 text-[0.78rem]">{ticketDate()}</span>
      </div>

      {flash && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-ok/10 px-4 py-3 text-sm font-medium text-ok">
          <CheckCircle2 aria-hidden="true" size={16} /> {flash}
        </p>
      )}
      {p.error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{p.error}</p>}
      {p.pending > 0 && (
        <p className="flex items-center gap-2 rounded-lg bg-carbon-wash px-4 py-3 text-sm font-medium text-carbon">
          <CloudOff aria-hidden="true" size={16} />
          {p.pending} {p.pending === 1 ? 'entry' : 'entries'} waiting to sync. They'll send when you're back online.
        </p>
      )}

      <Coupon as="section" aria-label="Generator">
        <CouponHead
          right={
            <span className={`carbon text-[0.75rem] ${p.service.overdue ? 'text-void' : 'text-yellow'}`}>
              {p.service.overdue ? `SERVICE OVERDUE ${formatHours(-p.service.dueIn)} H` : `SERVICE IN ${formatHours(p.service.dueIn)} H`}
            </span>
          }
        >
          <Zap aria-hidden="true" size={14} strokeWidth={2.5} /> Generator
        </CouponHead>
        <div className="flex items-center justify-between gap-4 px-5 pb-5 pt-4">
          {p.openRun ? (
            <div className="min-w-0">
              <p className="caps text-[0.75rem] text-ink-2">Running for</p>
              <p className="carbon text-[2.6rem] font-medium leading-none">{elapsed(now - Date.parse(p.openRun.started_at))}</p>
              <p className="mt-2 truncate text-sm text-ink-2">
                Started by {p.names[p.openRun.started_by] ?? 'you'} at {lagosTime(p.openRun.started_at)}
              </p>
              {p.openRun.reason && <p className="mt-0.5 truncate text-sm font-semibold text-ink">For {p.openRun.reason}</p>}
            </div>
          ) : (
            <div className="min-w-0">
              <p className="caps text-[0.75rem] text-ink-2">Status</p>
              <p className="text-[1.6rem] font-extrabold leading-tight [font-stretch:90%]">Off</p>
              <p className="mt-1 text-sm text-ink-2">
                {p.loading ? 'Checking…' : p.log.runs[0]?.stopped_at ? `Last stopped at ${lagosTime(p.log.runs[0].stopped_at)}` : 'No runs this month yet.'}
              </p>
            </div>
          )}
          {p.openRun
            ? <Stamp label="Running" tone="ok" press={justStarted} className="shrink-0 text-[0.95rem]" />
            : <Stamp label="Stopped" tone="navy" className="shrink-0 text-[0.95rem]" />}
        </div>
        {canLog && (
          <>
            <Perforation />
            <div className="px-5 py-4">
              {p.openRun ? (
                <button data-offline-ok className="btn btn-navy w-full" disabled={p.busy} onClick={() => void onStop()}>
                  <Square aria-hidden="true" size={16} strokeWidth={3} /> Stop generator
                </button>
              ) : askingWhy ? (
                <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void onStart() }}>
                  <p className="font-bold [font-stretch:90%]">Why is it going on?</p>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Common reasons">
                    {RUN_REASONS.map((r) => (
                      <button key={r} type="button" data-offline-ok aria-pressed={reason === r}
                        className={`caps min-h-11 rounded-full px-4 text-[0.8rem] ${reason === r ? 'bg-navy text-yellow' : 'bg-stock text-navy'}`}
                        onClick={() => setReason(r)}>
                        {r}
                      </button>
                    ))}
                  </div>
                  <Field label="Or type the reason">
                    <input className="field-input" maxLength={120} placeholder="e.g. Wedding programme"
                      value={RUN_REASONS.includes(reason) ? '' : reason} onChange={(e) => setReason(e.target.value)} />
                  </Field>
                  <div className="flex flex-col gap-2">
                    <button data-offline-ok className="btn btn-primary w-full" disabled={p.busy || reason.trim().length < 2}>
                      <Play aria-hidden="true" size={16} strokeWidth={3} /> Start generator now
                    </button>
                    <button type="button" data-offline-ok className="btn btn-ghost btn-sm w-full" onClick={() => { setAskingWhy(false); setReason('') }}>Cancel</button>
                  </div>
                </form>
              ) : (
                <button data-offline-ok className="btn btn-primary w-full" disabled={p.busy || p.loading} onClick={() => setAskingWhy(true)}>
                  <Play aria-hidden="true" size={16} strokeWidth={3} /> Start generator
                </button>
              )}
            </div>
          </>
        )}
      </Coupon>

      {!canLog && (
        <p className="px-1 text-[0.95rem] text-ink-2">Only admins and the Power unit can log generator runs, fuel and maintenance.</p>
      )}

      <Coupon as="section" aria-label="This month">
        <CouponHead right={<Link to="/power/summary" className="caps -my-2.5 inline-flex min-h-11 items-center text-[0.75rem] text-yellow underline">Report</Link>}>
          {monthLabel(p.year, p.month)}
        </CouponHead>
        <div className="grid grid-cols-3 gap-4 px-5 py-4">
          <CouponField label="Hours"><span className="carbon">{formatHours(p.summary.runHours)}</span></CouponField>
          <CouponField label="Fuel (L)"><span className="carbon">{p.summary.litres}</span></CouponField>
          <CouponField label="Spent"><span className="carbon">{formatNaira(p.summary.totalCost)}</span></CouponField>
        </div>
      </Coupon>

      {canLog && (
        <div className="grid grid-cols-2 gap-3">
          <Link data-offline-ok to="/power/fuel" className="btn btn-ghost btn-sm"><Fuel aria-hidden="true" size={16} /> Log fuel</Link>
          <Link data-offline-ok to="/power/maintenance" className="btn btn-ghost btn-sm"><Wrench aria-hidden="true" size={16} /> Maintenance</Link>
        </div>
      )}

      <section aria-label="Log" className="flex flex-col gap-4">
        <h2 className="px-1 text-lg font-bold [font-stretch:90%]">Log</h2>
        {!p.loading && entries.length === 0 && (
          <p className="px-1 text-[0.95rem] text-ink-2">Nothing logged this month yet.</p>
        )}
        {days.map((day) => (
          <div key={day} className="flex flex-col gap-2">
            <p className="carbon px-1 text-[0.8rem]">{ticketDate(new Date(`${day}T12:00:00Z`))}</p>
            <Coupon as="div" className="divide-y divide-dashed divide-rule">
              {entries.filter((e) => lagosDayKey(e.at) === day).map((e) => (
                <div key={e.key} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-stock text-navy">
                    <e.icon aria-hidden="true" size={17} strokeWidth={2.25} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{e.title}</p>
                    <p className="line-clamp-2 text-sm text-ink-2">{e.meta}</p>
                  </div>
                  <span className="carbon shrink-0 text-[0.85rem]">{e.value}</span>
                  {deletable(e) && (
                    <button aria-label={`Delete ${e.title}`} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-md text-ink-2 hover:text-void"
                      onClick={() => void onDelete(e)}>
                      <Trash2 aria-hidden="true" size={16} />
                    </button>
                  )}
                </div>
              ))}
            </Coupon>
          </div>
        ))}
      </section>
    </div>
  )
}
