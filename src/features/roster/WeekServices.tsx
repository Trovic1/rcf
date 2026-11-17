import { useState, type FormEvent } from 'react'
import { CalendarDays, Plus, RotateCcw, Trash2 } from 'lucide-react'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import { lagosDayKey, lagosTime, ticketDate } from '../../ui/format'
import { addSpecialService, deleteEvent, fetchServiceTimes, restoreEvent, setEventTime } from './api'
import { EVENT_LABELS, eventLabel, type EventKind, type RosterEvent } from './types'
import { addDays, lagosInstant, weekEvents } from './weeks'

const NAME_MAX = 60
const REGULAR: EventKind[] = ['sunday_service', 'monday_service', 'wednesday_service', 'unit_meeting', 'setup']

/**
 * Executive/admin tool: everything on this week (Sunday, Monday, Wednesday, the unit meeting, special services),
 * each removable when it isn't happening; removed regular ones can be put back; special services added on any day.
 */
export default function WeekServices({ weekStart, events, published, busy, run }: {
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
  // a unit meeting on another day (e.g. Tuesday instead of Friday) is a meeting for everyone, not a service with duties
  const [what, setWhat] = useState<'special' | 'meeting'>('special')
  const [problem, setProblem] = useState<string | null>(null)
  const sorted = [...events].sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const missing = REGULAR.filter((k) => !events.some((e) => e.kind === k))

  function open() {
    setAdding(true)
    setProblem(null)
    choose('special')
  }

  /** Switches between a special service and a unit meeting, with the usual time for each (if it can be loaded). */
  function choose(next: 'special' | 'meeting') {
    setWhat(next)
    void fetchServiceTimes()
      .then((t) => setTime((next === 'meeting' ? t.meeting_time : t.weekday_service_time).slice(0, 5)))
      .catch(() => {})
  }

  function remove(e: RosterEvent) {
    const label = eventLabel(e)
    const when = `${ticketDate(new Date(e.starts_at))}`
    const warning = published
      ? `Remove ${label} (${when}) from this week? It disappears from everyone's roster and nobody is reminded about it. Any attendance or "can't make it" notes for it are deleted too.`
      : `Remove ${label} (${when}) from this week?`
    if (!window.confirm(warning)) return
    run(() => deleteEvent(e.id))
  }

  function putBack(kind: EventKind) {
    run(async () => {
      // the usual day and time for that service this week
      const times = await fetchServiceTimes()
      const usual = weekEvents(weekStart, times, times.meeting_time).find((e) => e.kind === kind)!
      await restoreEvent(weekStart, kind, usual.starts_at)
    })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!/^\d{2}:\d{2}$/.test(time)) {
      setProblem('Pick a start time.')
      return
    }
    const startsAt = lagosInstant(day, time)
    if (Date.parse(startsAt) < Date.now() && !window.confirm('That time has already passed. Add it anyway (e.g. to take attendance)?')) return
    if (what === 'meeting') {
      // one unit meeting a week: if there is one, it moves to the new day and time
      const meeting = events.find((e) => e.kind === 'unit_meeting')
      if (meeting && !window.confirm(`Move this week's unit meeting from ${ticketDate(new Date(meeting.starts_at))} ${lagosTime(meeting.starts_at)} to ${ticketDate(new Date(startsAt))} ${time}?`)) return
      run(async () => {
        if (meeting) await setEventTime(meeting.id, startsAt)
        else await restoreEvent(weekStart, 'unit_meeting', startsAt)
        setAdding(false)
      })
      return
    }
    run(async () => {
      await addSpecialService(weekStart, startsAt, name)
      setAdding(false)
      setName('')
    })
  }

  return (
    <Coupon as="section" aria-label="This week's services">
      <CouponHead><CalendarDays aria-hidden="true" size={14} strokeWidth={2.5} /> This week's services</CouponHead>
      {sorted.length === 0 && <p className="px-5 py-3 text-sm text-ink-2">Nothing on this week.</p>}
      <ul className="divide-y divide-dashed divide-rule">
        {sorted.map((e) => (
          <li key={e.id} className="flex items-center gap-3 px-5 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{eventLabel(e)}</p>
              <p className="carbon text-[0.75rem]">{ticketDate(new Date(e.starts_at))} · {lagosTime(e.starts_at)}</p>
            </div>
            <button className="btn btn-ghost btn-sm !text-void" disabled={busy} aria-label={`Remove ${eventLabel(e)}`} onClick={() => remove(e)}>
              <Trash2 aria-hidden="true" size={15} />
            </button>
          </li>
        ))}
      </ul>
      {missing.length > 0 && (
        <>
          <Perforation />
          <div className="flex flex-col gap-2 px-5 py-3">
            <p className="caps text-[0.75rem] text-ink-2">Removed this week</p>
            <div className="flex flex-wrap gap-2">
              {missing.map((k) => (
                <button key={k} className="btn btn-ghost btn-sm" disabled={busy} onClick={() => putBack(k)}>
                  <RotateCcw aria-hidden="true" size={14} /> Add back {EVENT_LABELS[k]}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <Perforation />
      {adding ? (
        <form onSubmit={submit} className="flex flex-col gap-3 px-5 py-3" aria-label="Add to this week">
          <div role="radiogroup" aria-label="What is it?" className="grid grid-cols-2 gap-1 rounded-md bg-stock p-1">
            {([['special', 'Special service'], ['meeting', 'Unit meeting']] as const).map(([value, label]) => (
              <button key={value} type="button" role="radio" aria-checked={what === value} disabled={busy} onClick={() => choose(value)}
                className={`caps min-h-11 rounded text-[0.75rem] ${what === value ? 'bg-navy text-yellow' : 'text-ink-2'}`}>
                {label}
              </button>
            ))}
          </div>
          <p className="text-sm text-ink-2">
            {what === 'meeting'
              ? 'Everyone is expected; no units or duties. If this week already has a unit meeting, it moves to this day.'
              : 'Everyone serves in their unit for this week, like Monday and Wednesday.'}
          </p>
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
          {what === 'special' && (
            <label className="flex flex-col gap-1">
              <span className="caps text-[0.75rem] text-ink-2">Name (optional)</span>
              <input className="field-input" maxLength={NAME_MAX} placeholder="Special Service" value={name}
                onChange={(e) => setName(e.target.value)} disabled={busy} />
            </label>
          )}
          {problem && <p role="alert" className="text-sm text-void">{problem}</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAdding(false)}>Cancel</button>
            <button className="btn btn-primary btn-sm" disabled={busy}>{what === 'meeting' ? 'Save meeting' : 'Add service'}</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-2 px-5 py-3">
          <button className="btn btn-ghost btn-sm justify-start" disabled={busy} onClick={open}>
            <Plus aria-hidden="true" size={15} /> Add a special service or meeting
          </button>
          <p className="text-sm text-ink-2">
            For an extra service, or a unit meeting on another day
            {published ? '. Everyone gets the usual reminders.' : '. Reminders go out once the week is published.'}
          </p>
        </div>
      )}
    </Coupon>
  )
}
