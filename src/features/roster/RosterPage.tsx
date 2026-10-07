import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BellRing, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, MessageCircle } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { shareText } from '../../lib/share'
import { UNITS, UNIT_LABELS, placementLabel } from '../../lib/types'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import Stamp from '../../ui/Stamp'
import UnitRibbon from '../../ui/UnitRibbon'
import { fetchRosterMembers, fetchWeek, type RosterMember, type WeekData } from './api'
import { fetchMyUnavailability, type Unavailability } from './attendanceApi'
import EventRow from './EventRow'
import ManageRoster from './ManageRoster'
import { rosterWhatsapp } from './shuffle'
import { addDays, weekLabel, weekStartFor } from './weeks'

const EMPTY: WeekData = { week: null, assignments: [], events: [] }

export default function RosterPage() {
  const { member } = useAuth()
  const isExec = member?.role === 'executive' || member?.role === 'admin'
  const [weekStart, setWeekStart] = useState(() => weekStartFor())
  const [data, setData] = useState<WeekData>(EMPTY)
  const [members, setMembers] = useState<RosterMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [d, m] = await Promise.all([fetchWeek(weekStart), fetchRosterMembers()])
      setData(d)
      setMembers(m)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [weekStart])

  useEffect(() => {
    setLoading(true)
    void load()
  }, [load])

  const [unavailable, setUnavailable] = useState<Unavailability[]>([])
  const eventIds = data.events.map((e) => e.id).join(',')
  const loadUnavailable = useCallback(async () => {
    if (!member || !eventIds) return setUnavailable([])
    try {
      setUnavailable(await fetchMyUnavailability(member.id, eventIds.split(',')))
    } catch {
      setUnavailable([])
    }
  }, [member, eventIds])
  useEffect(() => {
    void loadUnavailable()
  }, [loadUnavailable])

  const names = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m.full_name])), [members])
  const published = data.week?.status === 'published'
  const visible = published || (isExec && !!data.week)
  const mine = data.assignments.find((a) => a.member_id === member?.id)
  const me = members.find((m) => m.id === member?.id)

  return (
    <div className="flex flex-col gap-5">
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Roster</h1>

      <div className="flex items-center justify-between gap-2">
        <button aria-label="Previous week" className="grid size-10 place-items-center rounded-md hover:bg-white" onClick={() => setWeekStart((w) => addDays(w, -7))}>
          <ChevronLeft aria-hidden="true" size={20} />
        </button>
        <p className="carbon text-[0.9rem]">{weekLabel(weekStart)}</p>
        <button aria-label="Next week" className="grid size-10 place-items-center rounded-md hover:bg-white" onClick={() => setWeekStart((w) => addDays(w, 7))}>
          <ChevronRight aria-hidden="true" size={20} />
        </button>
      </div>

      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}

      {!loading && !visible && (
        <Coupon>
          <CouponHead><CalendarDays aria-hidden="true" size={14} strokeWidth={2.5} /> This week</CouponHead>
          <div className="flex items-center justify-between gap-4 px-5 py-5">
            <p className="text-[0.95rem] text-ink-2">This week's roster hasn't been published yet. Check back soon.</p>
            <Stamp label="Awaiting" className="shrink-0 text-[0.8rem]" />
          </div>
        </Coupon>
      )}

      {visible && (
        <>
          <Coupon as="section" aria-label="My post">
            <CouponHead right={!published ? <span className="caps text-[0.7rem] text-yellow">Draft</span> : undefined}>My post</CouponHead>
            <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-4">
              {mine ? (
                <div className="min-w-0">
                  {mine.northgate && <p className="caps text-[0.7rem] text-carbon">Northgate on Sunday, then</p>}
                  <p className="text-[1.6rem] font-extrabold leading-tight [font-stretch:90%]">
                    {mine.unit ? UNIT_LABELS[mine.unit] : 'Any unit'}
                  </p>
                </div>
              ) : (
                <p className="text-[0.95rem] text-ink-2">{me?.level === 500 ? '500L serve anywhere.' : "You're not on this week's roster."}</p>
              )}
            </div>
            <Perforation />
            <ul className="divide-y divide-dashed divide-rule">
              {data.events.map((e) => (
                <EventRow key={e.id} event={e} memberId={member!.id} isExec={isExec}
                  unavailable={unavailable.find((u) => u.event_id === e.id)} onChange={() => void loadUnavailable()} />
              ))}
            </ul>
          </Coupon>

          <Coupon as="section" aria-label="Team">
            <CouponHead right={
              <button className="caps flex items-center gap-1 text-[0.7rem] text-yellow"
                onClick={() => void shareText(rosterWhatsapp(weekStart, data.assignments, names, data.events))}>
                <MessageCircle aria-hidden="true" size={13} /> Share
              </button>
            }>Team</CouponHead>
            <div className="flex flex-col divide-y divide-dashed divide-rule">
              {UNITS.map((u) => {
                const people = data.assignments.filter((a) => a.unit === u)
                return (
                  <div key={u} className="flex items-start gap-3 px-5 py-3">
                    <UnitRibbon unit={u} level={400} className="mt-0.5 w-24 shrink-0 justify-center" />
                    <p className="text-[0.95rem]">
                      {people.length
                        ? people.map((a) => `${names[a.member_id] ?? 'Member'}${a.northgate ? ' (Mon, Wed)' : ''}`).join(', ')
                        : <span className="text-ink-2">No one yet</span>}
                    </p>
                  </div>
                )
              })}
              {data.assignments.some((a) => a.northgate) && (
                <div className="flex items-start gap-3 px-5 py-3">
                  <span className="tabcap caps mt-0.5 w-24 shrink-0 justify-center bg-navy text-yellow">Northgate</span>
                  <p className="text-[0.95rem]">
                    {data.assignments.filter((a) => a.northgate).map((a) => names[a.member_id] ?? 'Member').join(', ')}
                    <span className="text-ink-2"> · Sunday</span>
                  </p>
                </div>
              )}
            </div>
            {me && !mine && me.level !== 500 && (
              <p className="px-5 pb-3 text-sm text-ink-2">Your placement: {placementLabel(me)}</p>
            )}
          </Coupon>
        </>
      )}

      <div className={`grid gap-3 ${isExec ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <Link to="/roster/reminders" className="btn btn-ghost btn-sm">
          <BellRing aria-hidden="true" size={15} /> Reminders
        </Link>
        {isExec && (
          <Link to="/roster/attendance" className="btn btn-ghost btn-sm">
            <ClipboardList aria-hidden="true" size={15} /> Attendance record
          </Link>
        )}
      </div>

      {isExec && !loading && (
        <ManageRoster weekStart={weekStart} data={data} members={members} onChange={load} />
      )}
    </div>
  )
}
