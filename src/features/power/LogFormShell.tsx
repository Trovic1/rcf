import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, type LucideIcon } from 'lucide-react'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'

/** A log entry form issued as a coupon, with a back link to the Power tab. */
export default function LogFormShell({ title, icon: Icon, onSubmit, submitLabel, busy, error, children }: {
  title: string
  icon: LucideIcon
  onSubmit: (e: FormEvent) => void
  submitLabel: string
  busy: boolean
  error: string | null
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-5">
      <Link to="/power" className="caps flex min-h-11 items-center gap-1.5 self-start px-1 text-[0.75rem] text-ink-2">
        <ArrowLeft aria-hidden="true" size={15} /> Power
      </Link>
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">{title}</h1>
      <Coupon as="section">
        <CouponHead><Icon aria-hidden="true" size={14} strokeWidth={2.5} /> New entry</CouponHead>
        <form onSubmit={onSubmit} noValidate>
          <div className="flex flex-col gap-4 px-5 pb-5 pt-4">{children}</div>
          <Perforation />
          <div className="flex flex-col gap-3 px-5 py-4">
            {error && <p role="alert" className="text-sm font-medium text-void">{error}</p>}
            <button data-offline-ok className="btn btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
          </div>
        </form>
      </Coupon>
    </div>
  )
}
