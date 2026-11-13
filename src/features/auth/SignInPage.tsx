import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import GetAppLink from '../../ui/GetAppLink'
import { ArrowRight } from 'lucide-react'
import Field from '../../ui/Field'
import { signIn } from './api'
import AuthLayout from './AuthLayout'

export default function SignInPage() {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [forgot, setForgot] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(phone, password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      coupon="Member pass"
      title="Sign in"
      intro="Use the phone number you registered with."
      footer={
        <>
          New to the media team?{' '}
          <Link className="inline-block whitespace-nowrap py-2 font-semibold text-carbon underline" to="/sign-up">Create your profile</Link>
          <GetAppLink className="mx-auto mt-1 block w-fit" />
        </>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label="Phone number">
          <input className="field-input tnum" type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567"
            value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </Field>
        <Field label="Password">
          <input className="field-input" type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        {error && <p role="alert" className="text-sm font-medium text-void">{error}</p>}
        {forgot ? (
          <p role="status" className="rounded-md bg-carbon-wash px-3 py-2.5 text-sm text-ink">
            Ask an admin or executive to reset it. They'll send you a temporary password; sign in with it and the app
            will ask you to choose a new one.
          </p>
        ) : (
          <button type="button" className="-mt-2 self-end py-2 text-sm font-semibold text-carbon underline" onClick={() => setForgot(true)}>
            Forgot password?
          </button>
        )}
        <button className="btn btn-primary mt-2 w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
          {!busy && <ArrowRight aria-hidden="true" size={18} strokeWidth={2.5} />}
        </button>
      </form>
    </AuthLayout>
  )
}
