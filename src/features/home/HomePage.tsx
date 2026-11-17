import { useEffect, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { addToCalendar } from '../../lib/calendar'
import { useAuth } from '../../lib/auth/AuthProvider'
import { formatPhone } from '../../lib/phone'
import { ROLE_LABELS } from '../../lib/types'
import Coupon, { CouponField, CouponHead, Perforation } from '../../ui/Coupon'
import Stamp from '../../ui/Stamp'
import ThemeSwitch from '../../ui/ThemeSwitch'
import UnitRibbon from '../../ui/UnitRibbon'
import { lagosTime, monthYear, relativeDay, ticketDate } from '../../ui/format'
import AnnouncementsFeed from '../announcements/AnnouncementsFeed'
import AbsenceRequests from './AbsenceRequests'
import { BirthdaysCard } from './Birthdays'
import MyBiodata from './MyBiodata'
import MyPassword from './MyPassword'
import { fetchNextDuty, type UpcomingDuty } from '../roster/api'
import { useOnline } from '../../lib/useOnline'
import { dutyCalendarItem, postLabel } from '../roster/dutyCalendar'
import { eventLabel } from '../roster/types'

export default function HomePage() {
  const { member } = useAuth()
  if (!member) return null
  const firstName = member.full_name.split(' ')[0]

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">Home, {firstName}</h1>

      <NextDuty memberId={member.id} />

      {member.approves_absences && <AbsenceRequests />}

      <AnnouncementsFeed />

      <BirthdaysCard />

      <Coupon aria-label="Member pass">
        <CouponHead right={<span className="caps text-[0.75rem] text-on-navy-2">{ROLE_LABELS[member.role]}</span>}>
          Member pass
        </CouponHead>
        <div className="flex flex-col gap-4 px-5 pb-5 pt-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[1.35rem] font-extrabold leading-tight [font-stretch:90%]">{member.full_name}</p>
            <UnitRibbon unit={member.unit} level={member.level} className="mt-1 shrink-0" />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <CouponField label="Level"><span className="carbon">{member.level}L</span></CouponField>
            <CouponField label="Phone" className="col-span-2"><span className="carbon">{formatPhone(member.phone)}</span></CouponField>
          </div>
        </div>
        <Perforation />
        <div className="flex items-center justify-between px-5 py-3">
          <span className="caps text-[0.75rem] text-ink-2">Member since</span>
          <span className="carbon text-[0.82rem]">{monthYear(member.created_at)}</span>
        </div>
        <Perforation />
        <MyBiodata />
        <Perforation />
        <MyPassword />
        <Perforation />
        <div className="flex flex-col gap-2 px-5 pb-4 pt-3">
          <span className="caps text-[0.75rem] text-ink-2">Appearance</span>
          <ThemeSwitch />
        </div>
      </Coupon>
    </div>
  )
}

function postFor(duty: UpcomingDuty): string {
  return postLabel(duty.event, duty.assignment) ?? 'Not rostered'
}

function NextDuty({ memberId }: { memberId: string }) {
  // undefined while loading, null when no roster is out, 'offline' when it couldn't be checked
  const [result, setResult] = useState<UpcomingDuty | null | 'offline' | undefined>(undefined)
  const online = useOnline()

  useEffect(() => {
    let live = true
    fetchNextDuty(memberId).then((d) => live && setResult(d)).catch(() => live && setResult('offline'))
    return () => { live = false }
  }, [memberId, online])

  const offline = result === 'offline'
  const duty = offline ? null : result
  const when = duty ? relativeDay(duty.event.starts_at) : null
  return (
    <Coupon aria-label="Next duty" className="relative">
      <CouponHead right={<span className="carbon text-[0.78rem] !text-yellow">{ticketDate()}</span>}>Next duty</CouponHead>
      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 px-5 pb-5 pt-4">
        <CouponField label="Service" className="col-span-3">
          {duty ? <span className="text-[1.15rem] font-extrabold [font-stretch:90%]">{eventLabel(duty.event)}</span> : <span className="text-ink-2/60">—</span>}
        </CouponField>
        <CouponField label="Date"><span className="carbon text-[0.92rem]">{duty ? ticketDate(new Date(duty.event.starts_at)) : '— —'}</span></CouponField>
        <CouponField label="Time"><span className="carbon text-[0.92rem]">{duty ? lagosTime(duty.event.starts_at) : '--:--'}</span></CouponField>
        <CouponField label="Post">{duty ? postFor(duty) : <span className="text-ink-2/60">—</span>}</CouponField>
      </div>
      <Perforation />
      <div className="flex items-center gap-4 px-5 py-4">
        {duty ? (
          <>
            <div className="flex flex-1 flex-col items-start">
              <p className="text-[0.95rem] text-ink-2">Starts {when} at {lagosTime(duty.event.starts_at)}.</p>
              <button className="caps -ml-1 flex min-h-11 items-center gap-1 px-1 text-[0.75rem] text-carbon underline"
                onClick={() => void addToCalendar(dutyCalendarItem(duty.event, duty.assignment)).catch(() => {})}>
                <CalendarPlus aria-hidden="true" size={14} /> Add to calendar
              </button>
            </div>
            {when === 'today' && <Stamp label="Today" tone="ok" className="shrink-0 text-[0.8rem]" />}
          </>
        ) : (
          <>
            <p className="flex-1 text-[0.95rem] text-ink-2">
              {offline
                ? "You're offline. Your next duty will show here when you're back online."
                : duty === undefined ? 'Checking the roster…' : "Your duties will be issued here once the executives publish this week's roster."}
            </p>
            {offline && <Stamp label="Offline" className="absolute right-5 top-[4.25rem] text-[0.8rem]" />}
            {result === null && <Stamp label="Awaiting roster" className="absolute right-5 top-[4.25rem] text-[0.8rem]" />}
          </>
        )}
      </div>
    </Coupon>
  )
}
