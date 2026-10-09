import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Wrench } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import Field from '../../ui/Field'
import { fromLagosInput, lagosInputProblem, toLagosInput } from '../../ui/format'
import { canLogPower, fetchOnPowerDuty } from './api'
import LogFormShell from './LogFormShell'
import { submitOp } from './sync'
import { MAINTENANCE_LABELS, type MaintenanceKind } from './types'

const KINDS = Object.keys(MAINTENANCE_LABELS) as MaintenanceKind[]

export default function MaintenanceForm() {
  const { member } = useAuth()
  const navigate = useNavigate()
  const [when, setWhen] = useState(() => toLagosInput())
  const [kind, setKind] = useState<MaintenanceKind>('oil_change')
  const [cost, setCost] = useState('')
  const [notes, setNotes] = useState('')
  const [costError, setCostError] = useState<string | undefined>()
  const [whenError, setWhenError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [onDuty, setOnDuty] = useState<boolean | null>(null)
  useEffect(() => {
    fetchOnPowerDuty(member!.id).then(setOnDuty).catch(() => setOnDuty(false))
  }, [member])
  if (!canLogPower(member) && onDuty === false) return <Navigate to="/power" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const c = Number(cost || 0)
    const problem = lagosInputProblem(when, { noFuture: true })
    setWhenError(problem ?? undefined)
    if (!(c >= 0) || Number.isNaN(c)) {
      setCostError('Enter the amount paid, or 0.')
      return
    }
    setCostError(undefined)
    if (problem) return
    setBusy(true)
    setError(null)
    try {
      const outcome = await submitOp({
        id: crypto.randomUUID(),
        kind: 'maintenance',
        payload: { done_at: fromLagosInput(when), kind, cost_naira: c, notes: notes.trim() || null },
        queuedAt: new Date().toISOString(),
      }, member!.id)
      navigate('/power', { state: { flash: outcome === 'queued' ? 'Maintenance saved on this phone, waiting to sync.' : 'Maintenance saved.' } })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <LogFormShell title="Maintenance" icon={Wrench} onSubmit={onSubmit} submitLabel="Save maintenance" busy={busy} error={error}>
      <Field label="When" error={whenError}>
        <input className="field-input tnum" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type" hint={kind === 'repair' ? "Repairs don't reset the service clock." : 'Resets the service clock.'}>
          <select className="field-input" value={kind} onChange={(e) => setKind(e.target.value as MaintenanceKind)}>
            {KINDS.map((k) => <option key={k} value={k}>{MAINTENANCE_LABELS[k]}</option>)}
          </select>
        </Field>
        <Field label="Cost (₦)" error={costError}>
          <input className="field-input tnum" type="number" inputMode="numeric" min="0" step="1" value={cost} onChange={(e) => setCost(e.target.value)} />
        </Field>
      </div>
      <Field label="Notes">
        <input className="field-input" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Changed oil filter" />
      </Field>
    </LogFormShell>
  )
}
