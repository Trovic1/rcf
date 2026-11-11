import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowLeft, TriangleAlert } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { UNIT_LABELS } from '../../lib/types'
import Coupon, { CouponHead } from '../../ui/Coupon'
import Field from '../../ui/Field'
import { fetchEquipment, type Equipment } from './api'
import { reportFault, validateFault } from './faultsApi'

/** Any member reports something broken, with an optional photo. Executives and admins get a push. */
export default function FaultReportPage() {
  const { member } = useAuth()
  const navigate = useNavigate()
  const [items, setItems] = useState<Equipment[]>([])
  const [equipmentId, setEquipmentId] = useState('')
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [errors, setErrors] = useState<ReturnType<typeof validateFault>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    // the list is a convenience: the report works without it
    fetchEquipment().then(setItems).catch(() => {})
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problems = validateFault({ title, details })
    setErrors(problems)
    if (Object.keys(problems).length) return
    setBusy(true)
    setFormError(null)
    try {
      const { told } = await reportFault({ title, details, equipment_id: equipmentId || null, photo }, member!.id)
      navigate('/equipment', {
        state: { flash: told ? 'Fault reported. The executives have been told.' : 'Fault reported. The executives will see it here.' },
      })
    } catch (err) {
      setFormError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Link to="/equipment" className="caps flex min-h-11 items-center gap-1.5 self-start px-1 text-[0.75rem] text-ink-2">
        <ArrowLeft aria-hidden="true" size={15} /> Equipment
      </Link>
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Report a fault</h1>
      <Coupon as="section" aria-label="Fault report">
        <CouponHead><TriangleAlert aria-hidden="true" size={14} strokeWidth={2.5} /> What's broken?</CouponHead>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 pb-5 pt-4">
          <Field label="Equipment" hint="Optional. Pick it if it's on the list.">
            <select className="field-input" value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)} disabled={busy}>
              <option value="">Not on the list / not sure</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.name}{i.unit ? ` (${UNIT_LABELS[i.unit]})` : ''}</option>)}
            </select>
          </Field>
          <Field label="What's wrong" error={errors.title}>
            <input className="field-input" maxLength={80} placeholder="e.g. Channel 3 has no sound" value={title}
              onChange={(e) => setTitle(e.target.value)} aria-invalid={errors.title ? true : undefined} disabled={busy} />
          </Field>
          <Field label="Details" error={errors.details} hint="Optional. When it started, what you tried.">
            <textarea className="field-input min-h-24 !py-3" maxLength={500} value={details}
              onChange={(e) => setDetails(e.target.value)} aria-invalid={errors.details ? true : undefined} disabled={busy} />
          </Field>
          <Field label="Photo" hint="Optional.">
            <input className="field-input !py-2 text-sm text-ink-2" type="file" accept="image/*" capture="environment"
              onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} disabled={busy} />
          </Field>
          {formError && <p role="alert" className="text-sm font-medium text-void">{formError}</p>}
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Sending…' : 'Report fault'}</button>
        </form>
      </Coupon>
    </div>
  )
}
