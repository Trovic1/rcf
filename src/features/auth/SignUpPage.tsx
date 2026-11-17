import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { FIXED_UNIT_LEVEL, LEVELS, UNITS, UNIT_LABELS } from '../../lib/types'
import BiodataFields from '../../ui/BiodataFields'
import Field from '../../ui/Field'
import { signUp } from './api'
import AuthLayout from './AuthLayout'
import { validateSignUp, type SignUpValues } from './validation'

const empty: SignUpValues = { fullName: '', phone: '', unit: '', level: '', password: '', confirm: '', department: '', dob: '', lodge: '', gate: '' }

export default function SignUpPage() {
  const [v, setV] = useState<SignUpValues>(empty)
  const [errors, setErrors] = useState<Partial<Record<keyof SignUpValues, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (key: keyof SignUpValues) => (e: { target: { value: string } }) =>
    setV((prev) => ({ ...prev, [key]: e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const result = validateSignUp(v)
    setErrors(result.errors)
    if (!result.values) return
    setBusy(true)
    setFormError(null)
    try {
      await signUp(result.values) // on success the auth listener moves the app to the "waiting for approval" screen
    } catch (err) {
      setFormError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const invalid = (key: keyof SignUpValues) => (errors[key] ? true : undefined)

  return (
    <AuthLayout
      coupon="New member"
      title="Create your profile"
      intro="An admin will approve you before you can use the app."
      footer={
        <>
          Already have an account?{' '}
          <Link className="inline-block whitespace-nowrap py-2 font-semibold text-carbon underline" to="/">Sign in</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label="Full name" error={errors.fullName}>
          <input className="field-input" autoComplete="name" value={v.fullName} onChange={set('fullName')} aria-invalid={invalid('fullName')} />
        </Field>
        <Field label="Phone number" error={errors.phone}>
          <input className="field-input tnum" type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567"
            value={v.phone} onChange={set('phone')} aria-invalid={invalid('phone')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Level" error={errors.level}>
            <select className="field-input tnum" value={v.level} onChange={set('level')} aria-invalid={invalid('level')}>
              <option value="">Choose…</option>
              {LEVELS.map((l) => <option key={l} value={l}>{l}L</option>)}
            </select>
          </Field>
          {Number(v.level) === FIXED_UNIT_LEVEL ? (
            <Field label="Unit" error={errors.unit}>
              <select className="field-input" value={v.unit} onChange={set('unit')} aria-invalid={invalid('unit')}>
                <option value="">Choose…</option>
                {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
              </select>
            </Field>
          ) : (
            v.level && (
              <p className="self-end pb-3 text-sm text-ink-2">
                {Number(v.level) === 500 ? '500L serve anywhere, so no unit.' : 'You rotate between units each week.'}
              </p>
            )
          )}
        </div>
        <BiodataFields
          values={{ department: v.department ?? '', dob: v.dob ?? '', lodge: v.lodge ?? '', gate: v.gate ?? '' }}
          errors={{ department: errors.department, dob: errors.dob, lodge: errors.lodge, gate: errors.gate }}
          onChange={(bio) => setV((prev) => ({ ...prev, ...bio }))} />
        <Field label="Password" error={errors.password} hint="At least 8 characters.">
          <input className="field-input" type="password" autoComplete="new-password" value={v.password} onChange={set('password')} aria-invalid={invalid('password')} />
        </Field>
        <Field label="Confirm password" error={errors.confirm}>
          <input className="field-input" type="password" autoComplete="new-password" value={v.confirm} onChange={set('confirm')} aria-invalid={invalid('confirm')} />
        </Field>
        {formError && <p role="alert" className="text-sm font-medium text-void">{formError}</p>}
        <button className="btn btn-primary mt-2 w-full" disabled={busy}>{busy ? 'Creating…' : 'Create profile'}</button>
      </form>
    </AuthLayout>
  )
}
