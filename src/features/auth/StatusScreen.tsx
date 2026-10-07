import { RefreshCw } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Gate } from '../../lib/auth/gate'
import { formatPhone } from '../../lib/phone'
import { UNIT_LABELS } from '../../lib/types'
import Coupon, { CouponField, CouponHead, Perforation } from '../../ui/Coupon'
import Stamp, { type StampTone } from '../../ui/Stamp'
import Wordmark from '../../ui/Wordmark'

const COPY: Partial<Record<Gate, { title: string; body: string; stamp: string; tone: StampTone }>> = {
  pending: {
    title: 'Waiting for approval',
    body: 'Your profile has been created. An executive needs to approve it before you can use the app.',
    stamp: 'Pending',
    tone: 'carbon',
  },
  deactivated: {
    title: 'Account deactivated',
    body: 'Your account has been deactivated. Speak to a media executive if you think this is a mistake.',
    stamp: 'Void',
    tone: 'void',
  },
  'no-profile': {
    title: 'Profile not found',
    body: 'We could not find your media team profile. Speak to a media executive.',
    stamp: 'No record',
    tone: 'void',
  },
  error: {
    title: 'Could not connect',
    body: 'Check your internet connection and try again.',
    stamp: 'No signal',
    tone: 'navy',
  },
}

export default function StatusScreen({ gate }: { gate: Gate }) {
  const { member, refreshMember, signOut } = useAuth()
  const copy = COPY[gate] ?? COPY['no-profile']!
  return (
    <div className="min-h-dvh bg-stock">
      <header className="bg-navy px-6 pb-20 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
        <div className="mx-auto max-w-md">
          <Wordmark className="h-8 w-auto" />
        </div>
      </header>
      <main className="mx-auto -mt-12 max-w-md px-4 pb-10">
        <Coupon as="section">
          <CouponHead>Member pass</CouponHead>
          <div className="relative px-5 pb-6 pt-5">
            <Stamp label={copy.stamp} tone={copy.tone} press className="absolute right-4 top-4 text-lg" />
            <h1 className="max-w-[70%] text-[1.6rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">{copy.title}</h1>
            <p className="mt-2 text-[0.95rem] text-ink-2">{copy.body}</p>
            {member && (
              <div className="mt-5 grid grid-cols-2 gap-4 rounded-lg bg-stock p-4">
                <CouponField label="Name" className="col-span-2">{member.full_name}</CouponField>
                <CouponField label="Unit">{UNIT_LABELS[member.unit]}</CouponField>
                <CouponField label="Phone"><span className="carbon text-[0.9rem]">{formatPhone(member.phone)}</span></CouponField>
              </div>
            )}
          </div>
          <Perforation />
          <div className="flex gap-3 px-5 py-4">
            <button className="btn btn-primary flex-1" onClick={() => void refreshMember()}>
              <RefreshCw aria-hidden="true" size={17} strokeWidth={2.5} />
              {gate === 'error' ? 'Try again' : 'Check again'}
            </button>
            <button className="btn btn-ghost" onClick={() => void signOut()}>Sign out</button>
          </div>
        </Coupon>
      </main>
    </div>
  )
}
