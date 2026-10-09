import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { ArrowLeft, Megaphone } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { UNITS, UNIT_LABELS, type Unit, isAdmin } from '../../lib/types'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import Field from '../../ui/Field'
import { fromLagosInput, lagosInputProblem, lagosTime, ticketDate, toLagosInput } from '../../ui/format'
import { createAnnouncement, sendNow } from './api'

export default function ComposeAnnouncement() {
  const { member } = useAuth()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState<'everyone' | 'units'>('everyone')
  const [units, setUnits] = useState<Unit[]>([])
  const [timing, setTiming] = useState<'now' | 'later'>('now')
  const [sendAt, setSendAt] = useState(() => toLagosInput(new Date(Date.now() + 3_600_000)))
  const [errors, setErrors] = useState<{ title?: string; body?: string; units?: string; sendAt?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!isAdmin(member?.role)) return <Navigate to="/announcements" replace />

  function toggleUnit(u: Unit) {
    setUnits((list) => (list.includes(u) ? list.filter((x) => x !== u) : UNITS.filter((x) => x === u || list.includes(x))))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (title.trim().length < 2) next.title = 'Give it a short title.'
    if (body.trim().length < 1) next.body = 'Write the message.'
    if (audience === 'units' && units.length === 0) next.units = 'Pick at least one unit.'
    const sendAtProblem = timing === 'later' ? lagosInputProblem(sendAt, { mustBeFuture: true }) : null
    if (sendAtProblem) next.sendAt = sendAtProblem
    const when = timing === 'later' && !sendAtProblem ? fromLagosInput(sendAt) : null
    setErrors(next)
    if (Object.keys(next).length) return

    setBusy(true)
    setError(null)
    let created
    try {
      created = await createAnnouncement(
        { title: title.trim(), body: body.trim(), audience_units: audience === 'units' ? units : null, ...(when ? { send_at: when } : {}) },
        member!.id,
      )
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
      return
    }
    if (when) {
      navigate('/announcements', { state: { flash: `Scheduled for ${ticketDate(new Date(when))} at ${lagosTime(when)}.` } })
      return
    }
    // it is saved now: whatever happens with the push, don't leave the form up to be sent again
    let flash: string
    try {
      const reached = await sendNow(created.id)
      flash = `Sent to ${reached} ${reached === 1 ? 'phone' : 'phones'}.`
    } catch (err) {
      flash = (err as Error).message
    }
    navigate('/announcements', { state: { flash } })
  }

  const radio = 'size-5 accent-[var(--color-navy)]'

  return (
    <div className="flex flex-col gap-5">
      <Link to="/announcements" className="caps flex min-h-11 items-center gap-1.5 self-start px-1 text-[0.75rem] text-ink-2">
        <ArrowLeft aria-hidden="true" size={15} /> Announcements
      </Link>
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">New announcement</h1>
      <Coupon as="section">
        <CouponHead><Megaphone aria-hidden="true" size={14} strokeWidth={2.5} /> Compose</CouponHead>
        <form onSubmit={onSubmit} noValidate>
          <div className="flex flex-col gap-4 px-5 pb-5 pt-4">
            <Field label="Title" error={errors.title}>
              <input className="field-input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Rehearsal moved to 4pm" />
            </Field>
            <Field label="Message" error={errors.body}>
              <textarea className="field-input min-h-32 !py-3" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
            </Field>

            <fieldset className="flex flex-col gap-2">
              <legend className="caps mb-1.5 text-[0.75rem] text-ink-2">Send to</legend>
              <label className="flex items-center gap-2"><input type="radio" name="audience" className={radio} checked={audience === 'everyone'} onChange={() => setAudience('everyone')} /> Everyone</label>
              <label className="flex items-center gap-2"><input type="radio" name="audience" className={radio} checked={audience === 'units'} onChange={() => setAudience('units')} /> Chosen units</label>
              {audience === 'units' && (
                <div className="ml-7 grid grid-cols-2 gap-2">
                  {UNITS.map((u) => (
                    <label key={u} className="flex items-center gap-2">
                      <input type="checkbox" className={radio} checked={units.includes(u)} onChange={() => toggleUnit(u)} /> {UNIT_LABELS[u]}
                    </label>
                  ))}
                </div>
              )}
              {errors.units && <span className="text-sm font-medium text-void">{errors.units}</span>}
            </fieldset>

            <fieldset className="flex flex-col gap-2">
              <legend className="caps mb-1.5 text-[0.75rem] text-ink-2">When</legend>
              <label className="flex items-center gap-2"><input type="radio" name="timing" className={radio} checked={timing === 'now'} onChange={() => setTiming('now')} /> Now</label>
              <label className="flex items-center gap-2"><input type="radio" name="timing" className={radio} checked={timing === 'later'} onChange={() => setTiming('later')} /> Schedule</label>
              {timing === 'later' && (
                <div className="ml-7">
                  <Field label="Send at" error={errors.sendAt}>
                    <input type="datetime-local" className="field-input tnum" value={sendAt} onChange={(e) => setSendAt(e.target.value)} />
                  </Field>
                </div>
              )}
            </fieldset>
          </div>
          <Perforation />
          <div className="flex flex-col gap-3 px-5 py-4">
            {error && <p role="alert" className="text-sm font-medium text-void">{error}</p>}
            <button className="btn btn-primary w-full" disabled={busy}>
              {busy ? 'Sending…' : timing === 'now' ? 'Send now' : 'Schedule'}
            </button>
          </div>
        </form>
      </Coupon>
    </div>
  )
}
