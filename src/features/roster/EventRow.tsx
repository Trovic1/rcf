import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { CalendarPlus, ClipboardCheck } from 'lucide-react'
import { addToCalendar } from '../../lib/calendar'
import { lagosTime, ticketDate } from '../../ui/format'
import { markUnavailable, withdrawUnavailable, type Unavailability } from './attendanceApi'
import { dutyCalendarItem } from './dutyCalendar'
import { eventLabel, type Assignment, type RosterEvent } from './types'

/** One service or meeting in the week: time, "can't make it" for members, register link for executives. */
export default function EventRow({ event, assignment, memberId, isExec, unavailable, onChange }: {
  event: RosterEvent
  /** My posting for this week (for the calendar entry); null when I'm not on it. */
  assignment?: Pick<Assignment, 'unit' | 'northgate'> | null
  memberId: string
  isExec: boolean
  unavailable: Unavailability | undefined
  onChange: () => void
}) {
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const upcoming = Date.parse(event.starts_at) > Date.now()

  async function act(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      setAsking(false)
      setReason('')
      onChange()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function send(e: FormEvent) {
    e.preventDefault()
    if (reason.trim().length < 2) {
      setError('Give a short reason.')
      return
    }
    void act(() => markUnavailable(event.id, memberId, reason))
  }

  return (
    <li className="flex flex-col gap-2 px-5 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{eventLabel(event)}</p>
          <p className="carbon text-[0.75rem]">{ticketDate(new Date(event.starts_at))}</p>
        </div>
        <div className="flex items-center gap-3">
          {isExec && (
            <Link to={`/roster/attendance/${event.id}`} aria-label={`Register for ${eventLabel(event)}`}
              className="caps flex h-11 items-center gap-1 rounded-md px-2 text-[0.75rem] text-carbon hover:bg-carbon-wash">
              <ClipboardCheck aria-hidden="true" size={15} /> Register
            </Link>
          )}
          <span className="carbon text-[1.05rem]">{lagosTime(event.starts_at)}</span>
        </div>
      </div>

      {unavailable ? (
        <div className={`flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm ${
          unavailable.status === 'denied' ? 'bg-void/10 text-void' : unavailable.status === 'accepted' ? 'bg-ok/10 text-ok' : 'bg-carbon-wash text-carbon'}`}>
          <span>
            <span className="block font-semibold">
              {unavailable.status === 'accepted' ? 'Excused ✓' : unavailable.status === 'denied' ? 'Request denied: you are still expected' : "Can't make it: waiting for approval"}
            </span>
            Your reason: {unavailable.reason}
            {unavailable.decision_note && <span className="block">Note: {unavailable.decision_note}</span>}
          </span>
          {upcoming && (
            <button className="caps shrink-0 text-[0.75rem] underline" disabled={busy}
              onClick={() => void act(() => withdrawUnavailable(event.id, memberId))}>Withdraw</button>
          )}
        </div>
      ) : upcoming && !asking ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <button className="caps text-[0.75rem] text-ink-2 underline" onClick={() => setAsking(true)}
            aria-label={`Can't make it to ${eventLabel(event)}`}>
            Can't make it?
          </button>
          <button className="caps flex min-h-11 items-center gap-1 text-[0.75rem] text-carbon underline"
            aria-label={`Add ${eventLabel(event)} to calendar`}
            onClick={() => void addToCalendar(dutyCalendarItem(event, assignment)).catch((e: Error) => setError(e.message))}>
            <CalendarPlus aria-hidden="true" size={14} /> Add to calendar
          </button>
        </div>
      ) : null}

      {asking && (
        <form onSubmit={send} className="flex gap-2">
          <input aria-label="Reason" className="field-input !min-h-11 !text-sm" maxLength={200} placeholder="Reason, e.g. exam"
            value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
          <button className="btn btn-navy btn-sm" disabled={busy}>Send</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-void">{error}</p>}
    </li>
  )
}
