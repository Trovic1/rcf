import type { LucideIcon } from 'lucide-react'
import Coupon, { CouponHead, Perforation } from './Coupon'
import Stamp from './Stamp'

/** Placeholder for a tab whose stage has not shipped yet. */
export default function NotYetIssued({ title, icon: Icon, stage, items }: {
  title: string
  icon: LucideIcon
  stage: number
  items: string[]
}) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">{title}</h1>
      <Coupon>
        <CouponHead right={<span className="carbon text-[0.72rem] text-yellow">STAGE {stage}</span>}>
          <Icon aria-hidden="true" size={14} strokeWidth={2.5} /> {title}
        </CouponHead>
        <div className="px-5 pb-5 pt-4">
          <p className="caps text-[0.75rem] text-ink-2">Coming in this tab</p>
          <ul className="mt-3 flex flex-col gap-2.5">
            {items.map((item, i) => (
              <li key={item} className="flex items-baseline gap-3 text-[0.98rem]">
                <span className="carbon w-5 shrink-0 text-[0.75rem]">{String(i + 1).padStart(2, '0')}</span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <Perforation />
        <div className="flex items-center justify-between gap-4 px-5 py-3.5">
          <p className="text-sm text-ink-2">This part of the app is being built next.</p>
          <Stamp label="Not yet issued" className="shrink-0 text-[0.75rem]" />
        </div>
      </Coupon>
    </div>
  )
}
