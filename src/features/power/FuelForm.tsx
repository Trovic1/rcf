import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Fuel } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import Field from '../../ui/Field'
import { fromLagosInput, lagosInputProblem, toLagosInput } from '../../ui/format'
import { canLogPower, fetchOnPowerDuty, fetchMemberNames, fetchSettings, uploadReceipt } from './api'
import { formatNaira } from './calc'
import LogFormShell from './LogFormShell'
import { submitOp } from './sync'

export default function FuelForm() {
  const { member } = useAuth()
  const navigate = useNavigate()
  const [when, setWhen] = useState(() => toLagosInput())
  const [litres, setLitres] = useState('')
  const [cost, setCost] = useState('')
  const [costTyped, setCostTyped] = useState(false)
  const [boughtBy, setBoughtBy] = useState(member?.id ?? '')
  const [photo, setPhoto] = useState<File | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [price, setPrice] = useState<number | null>(null)
  const [errors, setErrors] = useState<{ litres?: string; cost?: string; when?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchMemberNames().then(setNames).catch(() => setNames({}))
    fetchSettings().then((s) => setPrice(s.fuel_price_per_litre)).catch(() => setPrice(null))
  }, [])

  const [onDuty, setOnDuty] = useState<boolean | null>(null)
  useEffect(() => {
    fetchOnPowerDuty(member!.id).then(setOnDuty).catch(() => setOnDuty(false))
  }, [member])
  if (!canLogPower(member) && onDuty === false) return <Navigate to="/power" replace />

  function onLitres(value: string) {
    setLitres(value)
    const l = Number(value)
    if (!costTyped && price && l > 0) setCost(String(Math.round(l * price)))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const l = Number(litres)
    const c = Number(cost || 0)
    const next: typeof errors = {}
    if (!(l > 0) || l > 2000) next.litres = 'Enter the litres bought.'
    if (!(c >= 0) || Number.isNaN(c)) next.cost = 'Enter the amount paid.'
    const whenProblem = lagosInputProblem(when, { noFuture: true })
    if (whenProblem) next.when = whenProblem
    setErrors(next)
    if (Object.keys(next).length) return

    setBusy(true)
    setError(null)
    const clientId = crypto.randomUUID()
    let receiptPath: string | null = null
    let receiptNote = ''
    try {
      if (photo) {
        try {
          receiptPath = await uploadReceipt(photo, clientId)
        } catch (err) {
          const offline = typeof navigator !== 'undefined' && !navigator.onLine
          receiptNote = offline
            ? ' (receipt photo not uploaded: no connection)'
            : ` (receipt photo not uploaded: ${(err as Error).message || 'the photo could not be read'})`
        }
      }
      const outcome = await submitOp({
        id: clientId,
        kind: 'fuel',
        payload: { purchased_at: fromLagosInput(when), litres: l, cost_naira: c, bought_by: boughtBy, receipt_path: receiptPath },
        queuedAt: new Date().toISOString(),
      }, member!.id)
      const flash = outcome === 'queued' ? 'Fuel saved on this phone, waiting to sync.' : 'Fuel saved.'
      navigate('/power', { state: { flash: flash + receiptNote } })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const people = Object.entries(names).sort((a, b) => a[1].localeCompare(b[1]))

  return (
    <LogFormShell title="Log fuel" icon={Fuel} onSubmit={onSubmit} submitLabel="Save fuel" busy={busy} error={error}>
      <Field label="When" error={errors.when}>
        <input className="field-input tnum" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Litres" error={errors.litres}>
          <input className="field-input tnum" type="number" inputMode="decimal" min="0" step="0.1" value={litres}
            onChange={(e) => onLitres(e.target.value)} aria-invalid={errors.litres ? true : undefined} />
        </Field>
        <Field label="Cost (₦)" error={errors.cost} hint={price ? `${formatNaira(price)}/L` : undefined}>
          <input className="field-input tnum" type="number" inputMode="numeric" min="0" step="1" value={cost}
            onChange={(e) => { setCost(e.target.value); setCostTyped(true) }} aria-invalid={errors.cost ? true : undefined} />
        </Field>
      </div>
      <Field label="Bought by">
        <select className="field-input" value={boughtBy} onChange={(e) => setBoughtBy(e.target.value)}>
          {people.length === 0 && <option value={member!.id}>{member!.full_name}</option>}
          {people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </Field>
      <Field label="Receipt photo" hint="Optional. Snap the receipt so leadership can see it.">
        <input className="field-input !py-2 text-sm text-ink-2"
          type="file" accept="image/*" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
      </Field>
    </LogFormShell>
  )
}
