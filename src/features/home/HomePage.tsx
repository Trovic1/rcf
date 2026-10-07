import { useAuth } from '../../lib/auth/AuthProvider'
import { formatPhone } from '../../lib/phone'
import { ROLE_LABELS } from '../../lib/types'
import Coupon, { CouponField, CouponHead, Perforation } from '../../ui/Coupon'
import Stamp from '../../ui/Stamp'
import UnitRibbon from '../../ui/UnitRibbon'
import { monthYear, ticketDate } from '../../ui/format'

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

      <Coupon aria-label="Next duty">
        <CouponHead right={<span className="caps text-[0.7rem] text-yellow">Duty wallet</span>}>Next duty</CouponHead>
        <div className="grid grid-cols-3 gap-4 px-5 pb-5 pt-4">
          <CouponField label="Service"><span className="text-ink-2/60">—</span></CouponField>
          <CouponField label="Date"><span className="carbon text-ink-2/60">— —</span></CouponField>
          <CouponField label="Time"><span className="carbon text-ink-2/60">--:--</span></CouponField>
        </div>
        <Perforation />
        <div className="flex items-center gap-4 px-5 py-4">
          <p className="flex-1 text-[0.95rem] text-ink-2">
            Your duties will be issued here once the executives publish this semester's roster.
          </p>
          <Stamp label="Awaiting roster" className="shrink-0 text-[0.8rem]" />
        </div>
      </Coupon>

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
