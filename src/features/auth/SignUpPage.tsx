import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { LEVELS, UNITS, UNIT_LABELS } from '../../lib/types'
import { signUp } from './api'
import { buttonClass, inputClass } from './SignInPage'
import { validateSignUp, type SignUpValues } from './validation'

const empty: SignUpValues = { fullName: '', phone: '', unit: '', level: '', password: '', confirm: '' }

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

  const fieldError = (key: keyof SignUpValues) =>
    errors[key] && <span className="text-xs text-live">{errors[key]}</span>

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <header>
        <p className="text-sm font-medium uppercase tracking-widest text-accent">RCF Media</p>
        <h1 className="text-3xl font-semibold">Create your profile</h1>
        <p className="mt-1 text-sm text-muted">An executive will approve you before you can use the app.</p>
      </header>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Full name
          <input className={inputClass} autoComplete="name" value={v.fullName} onChange={set('fullName')} />
          {fieldError('fullName')}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Phone number
          <input className={inputClass} type="tel" inputMode="tel" autoComplete="tel" value={v.phone} onChange={set('phone')} />
          {fieldError('phone')}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Unit
            <select className={inputClass} value={v.unit} onChange={set('unit')}>
              <option value="">Choose…</option>
              {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
            </select>
            {fieldError('unit')}
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Level
            <select className={inputClass} value={v.level} onChange={set('level')}>
              <option value="">Choose…</option>
              {LEVELS.map((l) => <option key={l} value={l}>{l}L</option>)}
            </select>
            {fieldError('level')}
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          Password
          <input className={inputClass} type="password" autoComplete="new-password" value={v.password} onChange={set('password')} />
          {fieldError('password')}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Confirm password
          <input className={inputClass} type="password" autoComplete="new-password" value={v.confirm} onChange={set('confirm')} />
          {fieldError('confirm')}
        </label>
        {formError && <p role="alert" className="text-sm text-live">{formError}</p>}
        <button className={buttonClass} disabled={busy}>{busy ? 'Creating…' : 'Create profile'}</button>
      </form>
      <p className="text-center text-sm text-muted">
        Already have an account? <Link className="text-accent underline" to="/">Sign in</Link>
      </p>
    </main>
  )
}
