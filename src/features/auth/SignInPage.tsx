import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { signIn } from './api'

export const inputClass =
  'w-full rounded-xl border border-line bg-panel px-4 py-3 text-base outline-none focus:border-accent'
export const buttonClass =
  'w-full rounded-xl bg-accent px-4 py-3 font-semibold text-ink disabled:opacity-50'

export default function SignInPage() {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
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
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <header>
        <p className="text-sm font-medium uppercase tracking-widest text-accent">RCF Media</p>
        <h1 className="text-3xl font-semibold">Sign in</h1>
      </header>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Phone number
          <input className={inputClass} type="tel" inputMode="tel" autoComplete="tel"
            value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Password
          <input className={inputClass} type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p role="alert" className="text-sm text-live">{error}</p>}
        <button className={buttonClass} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="text-center text-sm text-muted">
        New to the media team? <Link className="text-accent underline" to="/sign-up">Create your profile</Link>
      </p>
    </main>
  )
}
