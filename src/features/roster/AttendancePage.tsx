import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ArrowLeft, ClipboardCheck } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import Stamp from '../../ui/Stamp'
import { lagosTime, ticketDate } from '../../ui/format'
import { fetchRosterMembers, fetchWeek, type RosterMember } from './api'
import { fetchEvent, fetchRegister, saveRegister, type AttendanceStatus, type TakenEvent } from './attendanceApi'
import { isAdmin } from '../../lib/types'
import { EVENT_LABELS } from './types'

const OPTIONS: Array<{ value: AttendanceStatus; label: string; on: string }> = [
  { value: 'present', label: 'Present', on: 'bg-ok text-white' },
  { value: 'absent', label: 'Absent', on: 'bg-void text-white' },
  { value: 'excused', label: 'Excused', on: 'bg-carbon text-white' },
]

/** The register for one service or meeting: everyone present unless marked otherwise. */
export default function AttendancePage() {
  const { eventId } = useParams()
  const { member } = useAuth()
  const isExec = isAdmin(member?.role)
  const [event, setEvent] = useState<TakenEvent | null>(null)
  const [members, setMembers] = useState<RosterMember[]>([])
  const [status, setStatus] = useState<Record<string, AttendanceStatus>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [northgate, setNorthgate] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [taken, setTaken] = useState(false)

  useEffect(() => {
    if (!eventId) return
    Promise.all([fetchEvent(eventId), fetchRosterMembers(), fetchRegister(eventId)])
      .then(async ([e, m, register]) => {
        setEvent(e)
        setMembers(m)
        setTaken(!!e.attendance_taken_at)
        const s: Record<string, AttendanceStatus> = {}
        const n: Record<string, string> = {}
        // before the first save, "can't make it" pre-fills Excused; once taken, the saved register is the truth
        // (Present is stored as no row, so pre-filling again would undo it)
        if (!e.attendance_taken_at) {
          for (const u of register.unavailable) {
            s[u.member_id] = 'excused'
            n[u.member_id] = u.reason
          }
        }
        for (const mark of register.marks) {
          s[mark.member_id] = mark.status
          if (mark.note) n[mark.member_id] = mark.note
        }
        setStatus(s)
        setNotes(n)
        if (e.kind === 'sunday_service' && e.week_start) {
          const week = await fetchWeek(e.week_start)
          setNorthgate(new Set(week.assignments.filter((a) => a.northgate).map((a) => a.member_id)))
        }
      })
      .catch((err: Error) => setError(err.message))
  }, [eventId])

  if (!isExec) return <Navigate to="/roster" replace />

  async function save() {
    if (!eventId) return
    setBusy(true)
    setError(null)
    try {
      const marks = members
        .filter((m) => (status[m.id] ?? 'present') !== 'present')
        .map((m) => ({
          member_id: m.id,
          status: status[m.id] as 'absent' | 'excused',
          // the reason box only shows for Excused, so only Excused keeps a note
          note: status[m.id] === 'excused' ? notes[m.id]?.trim() || null : null,
        }))
      await saveRegister(eventId, marks)
      setTaken(true)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const missed = members.filter((m) => (status[m.id] ?? 'present') === 'absent').length

  return (
    <div className="flex flex-col gap-5">
      <Link to="/roster" className="caps flex min-h-11 items-center gap-1.5 self-start px-1 text-[0.75rem] text-ink-2">
        <ArrowLeft aria-hidden="true" size={15} /> Roster
      </Link>
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h1 className="text-[1.5rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">
            {event ? EVENT_LABELS[event.kind] : 'Attendance'}
          </h1>
          {event && <p className="carbon text-[0.78rem]">{ticketDate(new Date(event.starts_at))} · {lagosTime(event.starts_at)}</p>}
        </div>
        {taken && <Stamp label="Taken" tone="ok" press className="text-[0.85rem]" />}
      </div>

      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}

      <Coupon as="section" aria-label="Register">
        <CouponHead right={<span className="carbon text-[0.75rem] text-yellow">{missed} ABSENT</span>}>
          <ClipboardCheck aria-hidden="true" size={14} strokeWidth={2.5} /> Register
        </CouponHead>
        <ul className="divide-y divide-dashed divide-rule">
          {members.map((m) => {
            const current = status[m.id] ?? 'present'
            return (
              <li key={m.id} className="px-4 py-3">
                <fieldset role="group" aria-label={m.full_name} className="flex flex-col gap-2">
                  <legend className="sr-only">{m.full_name}</legend>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate font-semibold">{m.full_name}</p>
                    <span className="carbon shrink-0 text-[0.75rem]">{northgate.has(m.id) ? 'NORTHGATE · ' : ''}{m.level}L</span>
                  </div>
                  <div className="grid grid-cols-3 overflow-hidden rounded-md border-2 border-rule">
                    {OPTIONS.map((o) => (
                      <label key={o.value}
                        className={`caps flex h-11 cursor-pointer items-center justify-center text-[0.75rem] has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-yellow ${current === o.value ? o.on : 'bg-white text-ink-2'}`}>
                        <input type="radio" name={`att-${m.id}`} value={o.value} checked={current === o.value} className="sr-only"
                          onChange={() => setStatus((s) => ({ ...s, [m.id]: o.value }))} />
                        {o.label}
                      </label>
                    ))}
                  </div>
                  {current === 'excused' && (
                    <input aria-label={`Reason for ${m.full_name}`} className="field-input !min-h-11 !text-sm" maxLength={200}
                      placeholder="Reason" value={notes[m.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [m.id]: e.target.value }))} />
                  )}
                </fieldset>
              </li>
            )
          })}
        </ul>
        <Perforation />
        <div className="px-5 py-4">
          <button className="btn btn-primary w-full" disabled={busy || members.length === 0} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save register'}
          </button>
        </div>
      </Coupon>
    </div>
  )
}
