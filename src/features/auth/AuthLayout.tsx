import type { ReactNode } from 'react'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import Wordmark from '../../ui/Wordmark'

/** Navy brand band with the form issued as a coupon below it. */
export default function AuthLayout({ coupon, title, intro, children, footer }: {
  coupon: string
  title: string
  intro?: string
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <div className="min-h-dvh bg-stock">
      <header className="on-navy bg-navy px-6 pb-24 pt-[calc(env(safe-area-inset-top)+2rem)] text-on-navy">
        <div className="mx-auto flex max-w-md items-center justify-between">
          <Wordmark className="h-9 w-auto" />
          <span className="caps text-[0.75rem] text-on-navy-2">Organizing Unit</span>
        </div>
        <p className="display mx-auto mt-10 max-w-md text-[2.6rem] text-on-navy">
          OC-HUB<span className="text-yellow">.</span>
        </p>
        <p className="mx-auto mt-3 max-w-md text-sm text-on-navy-2">Let all things be done decently and in order. <span className="whitespace-nowrap">1 Cor 14:40</span></p>
      </header>

      <main className="mx-auto -mt-16 max-w-md px-4 pb-10">
        <Coupon as="section">
          <CouponHead right={<span className="caps text-[0.75rem] text-yellow">Media team</span>}>{coupon}</CouponHead>
          <div className="px-5 pb-6 pt-5">
            <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight text-ink [font-stretch:90%]">{title}</h1>
            {intro && <p className="mt-1.5 text-[0.95rem] text-ink-2">{intro}</p>}
            <div className="mt-6">{children}</div>
          </div>
          <Perforation />
          <div className="px-5 py-4 text-center text-[0.95rem] text-ink-2">{footer}</div>
        </Coupon>
      </main>
    </div>
  )
}
