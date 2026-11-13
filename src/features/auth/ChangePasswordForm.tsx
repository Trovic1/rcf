import { useState, type FormEvent } from 'react'
import Field from '../../ui/Field'
import { changePassword, MIN_PASSWORD, newPasswordProblem } from './passwordApi'

/** New password + confirm. Used after an admin reset and from the Member pass. */
export default function ChangePasswordForm({ onDone, onCancel, submitLabel = 'Save new password' }: {
  onDone: () => void
  onCancel?: () => void
  submitLabel?: string
}) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problem = newPasswordProblem(password, confirm)
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await changePassword(password)
      onDone()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="New password" hint={`At least ${MIN_PASSWORD} characters.`}>
        <input className="field-input" type="password" autoComplete="new-password" value={password}
          onChange={(e) => setPassword(e.target.value)} disabled={busy} />
      </Field>
      <Field label="Confirm new password">
        <input className="field-input" type="password" autoComplete="new-password" value={confirm}
          onChange={(e) => setConfirm(e.target.value)} disabled={busy} />
      </Field>
      {error && <p role="alert" className="text-sm font-medium text-void">{error}</p>}
      <div className={onCancel ? 'grid grid-cols-2 gap-3' : ''}>
        {onCancel && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onCancel}>Cancel</button>}
        <button className={`btn btn-primary ${onCancel ? 'btn-sm' : 'w-full'}`} disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  )
}
