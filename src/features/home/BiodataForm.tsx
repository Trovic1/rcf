import { useState, type FormEvent } from 'react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { biodataProblems, type BiodataErrors, type BiodataValues } from '../../lib/biodata'
import BiodataFields from '../../ui/BiodataFields'
import { saveMyBiodata } from './biodataApi'

/** The member's own bio-data, saved with set_my_biodata. */
export default function BiodataForm({ onDone, onCancel, submitLabel = 'Save' }: {
  onDone?: () => void
  onCancel?: () => void
  submitLabel?: string
}) {
  const { member, patchMember } = useAuth()
  const [values, setValues] = useState<BiodataValues>({
    department: member?.department ?? '', dob: member?.dob ?? '', lodge: member?.lodge ?? '', gate: member?.gate ?? '',
  })
  const [errors, setErrors] = useState<BiodataErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problems = biodataProblems(values)
    setErrors(problems)
    if (Object.keys(problems).length) return
    setBusy(true)
    setFormError(null)
    try {
      patchMember(await saveMyBiodata(values))
      onDone?.()
    } catch (err) {
      setFormError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <BiodataFields values={values} errors={errors} onChange={setValues} disabled={busy} />
      {formError && <p role="alert" className="text-sm font-medium text-void">{formError}</p>}
      <div className={onCancel ? 'grid grid-cols-2 gap-3' : ''}>
        {onCancel && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onCancel}>Cancel</button>}
        <button className={`btn btn-primary ${onCancel ? 'btn-sm' : 'w-full'}`} disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  )
}
