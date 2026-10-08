import type { ReactNode } from 'react'

/** Navy coupon head with tab-cap field labels. */
export function CouponHead({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-t-[14px] bg-navy px-4 py-2.5 text-on-navy">
      <div className="caps flex items-center gap-2 text-[0.75rem] text-on-navy-2">{children}</div>
      {right}
    </div>
  )
}

/** A field on a coupon: small caps label over a value. */
export function CouponField({ label, children, className = '', truncate = false }: { label: string; children: ReactNode; className?: string; truncate?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="caps text-[0.75rem] text-ink-2">{label}</span>
      <span className={`min-w-0 text-base font-semibold text-ink ${truncate ? 'truncate' : 'break-words'}`}>{children}</span>
    </div>
  )
}

export function Perforation() {
  return <div className="perf" aria-hidden="true" />
}

export default function Coupon({ children, className = '', as: Tag = 'article', ...rest }: {
  children: ReactNode
  className?: string
  as?: 'article' | 'section' | 'div'
  'aria-label'?: string
}) {
  return (
    <Tag className={`coupon ${className}`} {...rest}>
      {children}
    </Tag>
  )
}
