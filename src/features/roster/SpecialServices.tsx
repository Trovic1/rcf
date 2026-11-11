import { useState, type FormEvent } from 'react'
import { Plus, Sparkles, Trash2 } from 'lucide-react'
import Coupon, { CouponHead } from '../../ui/Coupon'
import { lagosDayKey, lagosTime, ticketDate } from '../../ui/format'
import { addSpecialService, deleteSpecialService, fetchServiceTimes } from './api'
import { eventLabel, type RosterEvent } from './types'
import { addDays, lagosInstant } from './weeks'

const NAME_MAX = 60

/** Admin tool: extra services on any day of the week (e.g. a special Tuesday). Members serve in that week's units. */
export default function SpecialServices({ weekStart, events, published, busy, run }: {
  weekStart: string
  events: RosterEvent[]
  published: boolean
  busy: boolean
  run: (action: () => Promise<void>) => void
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const today = lagosDayKey(new Date().toISOString())
  const [adding, setAdding] = useState(false)
  const [day, setDay] = useState(days.includes(today) ? today : days[2])
  const [time, setTime] = useState('18:00')
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const specials = events.filter((e) => e.kind === 'special_service')

  function open() {
    setAdding(true)
    setProblem(null)
    // the usual weekday service time, if it can be loaded
    void fetchServiceTimes().then((t) => setTime(t.weekday_service_time.slice(0, 5))).catch(() => {})
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!/^\d{2}:\d{2}$/.test(time)) {
      setProblem('Pick a start time.')
      return
    }
    const startsAt = lagosInstant(day, time)
    if (Date.parse(startsAt) < Date.now() && !window.confirm('That time has already passed. Add it anyway (e.g. to take attendance)?')) return
    run(async () => {
      await addSpecialService(weekStart, startsAt, name)
      setAdding(false)
      setName('')
    })
  }

  return (
    <Coupon as="div">
      <CouponHead><Sparkles aria-hidden="true" size={14} strokeWidth={2.5} /> Special services</CouponHead>
      {specials.length > 0 && (
        <ul className="divide-y divide-dashed divide-rule">
          {specials.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{eventLabel(e)}</p>
                <p className="carbon text-[0.75rem]">{ticketDate(new Date(e.starts_at))} · {lagosTime(e.starts_at)}</p>
              </div>
              <button className="btn btn-ghost btn-sm !text-void" disabled={busy} aria-label={`Remove ${eventLabel(e)}`}
                onClick={() => window.confirm(`Remove ${eventLabel(e)}? Any attendance and "can't make it" notes for it go too.`)
                  && run(() => deleteSpecialService(e.id))}>
                <Trash2 aria-hidden="true" size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form onSubmit={submit} className="flex flex-col gap-3 px-5 py-3" aria-label="Add a special service">
          <label className="flex flex-col gap-1">
            <span className="caps text-[0.75rem] text-ink-2">Day</span>
            <select className="field-input" value={day} onChange={(e) => setDay(e.target.value)} disabled={busy}>
              {days.map((d) => <option key={d} value={d}>{ticketDate(new Date(`${d}T12:00:00Z`))}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="caps text-[0.75rem] text-ink-2">Start time</span>
            <input type="time" className="field-input tnum" value={time} onChange={(e) => setTime(e.target.value)} disabled={busy} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="caps text-[0.75rem] text-ink-2">Name (optional)</span>
            <input className="field-input" maxLength={NAME_MAX} placeholder="Special Service" value={name}
              onChange={(e) => setName(e.target.value)} disabled={busy} />
          </label>
          {problem && <p role="alert" className="text-sm text-void">{problem}</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAdding(false)}>Cancel</button>
            <button className="btn btn-primary btn-sm" disabled={busy}>Add service</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-2 px-5 py-3">
          <button className="btn btn-ghost btn-sm justify-start" disabled={busy} onClick={open}>
            <Plus aria-hidden="true" size={15} /> Add a special service
          </button>
          <p className="text-sm text-ink-2">
            For an extra service on any day. Everyone serves in their unit for this week
            {published ? ', and they get the usual reminders.' : '. Reminders go out once the week is published.'}
          </p>
        </div>
      )}
    </Coupon>
  )
}
