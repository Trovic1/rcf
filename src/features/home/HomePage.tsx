import { useEffect, useState } from 'react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { formatPhone } from '../../lib/phone'
import { ROLE_LABELS, UNIT_LABELS } from '../../lib/types'
import Coupon, { CouponField, CouponHead, Perforation } from '../../ui/Coupon'
import Stamp from '../../ui/Stamp'
import UnitRibbon from '../../ui/UnitRibbon'
import { lagosTime, monthYear, relativeDay, ticketDate } from '../../ui/format'
import AnnouncementsFeed from '../announcements/AnnouncementsFeed'
import { fetchNextDuty, type UpcomingDuty } from '../roster/api'
import { EVENT_LABELS } from '../roster/types'

export default function HomePage() {
  const { member } = useAuth()
  if (!member) return null
  const firstName = member.full_name.split(' ')[0]

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3 px-1">
        <h1 className="text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Welcome, {firstName}</h1>
        <span className="carbon pb-1 text-[0.78rem]">{ticketDate()}</span>
      </div>

      <NextDuty memberId={member.id} />

      <AnnouncementsFeed />

      <Coupon aria-label="Member pass">
        <CouponHead right={<span className="caps text-[0.7rem] text-on-navy-2">{ROLE_LABELS[member.role]}</span>}>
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
          <span className="caps text-[0.68rem] text-ink-2">Member since</span>
          <span className="carbon text-[0.82rem]">{monthYear(member.created_at)}</span>
        </div>
      </Coupon>
    </div>
  )
}

function postFor(duty: UpcomingDuty): string {
  if (duty.event.kind === 'unit_meeting') return 'Everyone'
  const a = duty.assignment
  if (!a) return 'Not rostered'
  if (duty.event.kind === 'sunday_service' && a.northgate) return 'Northgate'
  return a.unit ? UNIT_LABELS[a.unit] : 'Any unit'
}

function NextDuty({ memberId }: { memberId: string }) {
  const [duty, setDuty] = useState<UpcomingDuty | null | undefined>(undefined)

  useEffect(() => {
    let live = true
    fetchNextDuty(memberId).then((d) => live && setDuty(d)).catch(() => live && setDuty(null))
    return () => { live = false }
  }, [memberId])

  const when = duty ? relativeDay(duty.event.starts_at) : null
  return (
    <Coupon aria-label="Next duty">
      <CouponHead right={<span className="caps text-[0.7rem] text-yellow">Duty wallet</span>}>Next duty</CouponHead>
      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 px-5 pb-5 pt-4">
        <CouponField label="Service" className="col-span-3">
          {duty ? <span className="text-[1.15rem] font-extrabold [font-stretch:90%]">{EVENT_LABELS[duty.event.kind]}</span> : <span className="text-ink-2/60">—</span>}
        </CouponField>
        <CouponField label="Date"><span className="carbon text-[0.92rem]">{duty ? ticketDate(new Date(duty.event.starts_at)) : '— —'}</span></CouponField>
        <CouponField label="Time"><span className="carbon text-[0.92rem]">{duty ? lagosTime(duty.event.starts_at) : '--:--'}</span></CouponField>
        <CouponField label="Post">{duty ? postFor(duty) : <span className="text-ink-2/60">—</span>}</CouponField>
      </div>
      <Perforation />
      <div className="flex items-center gap-4 px-5 py-4">
        {duty ? (
          <>
            <p className="flex-1 text-[0.95rem] text-ink-2">Starts {when} at {lagosTime(duty.event.starts_at)}.</p>
            {when === 'today' && <Stamp label="Today" tone="ok" className="shrink-0 text-[0.8rem]" />}
          </>
        ) : (
          <>
            <p className="flex-1 text-[0.95rem] text-ink-2">
              {duty === undefined ? 'Checking the roster…' : "Your duties will be issued here once the executives publish this week's roster."}
            </p>
            {duty === null && <Stamp label="Awaiting roster" className="shrink-0 text-[0.8rem]" />}
          </>
        )}
      </div>
    </Coupon>
  )
}
