import { GATES, GATE_LABELS, type BiodataErrors, type BiodataValues } from '../lib/biodata'
import Field from './Field'

/** Department, date of birth, lodge/location and gate. Used at sign-up and on the bio-data screens. */
export default function BiodataFields({ values, errors, onChange, disabled = false }: {
  values: BiodataValues
  errors: BiodataErrors
  onChange: (next: BiodataValues) => void
  disabled?: boolean
}) {
  const set = (key: keyof BiodataValues) => (e: { target: { value: string } }) => onChange({ ...values, [key]: e.target.value })
  const invalid = (key: keyof BiodataValues) => (errors[key] ? true : undefined)
  return (
    <>
      <Field label="Department" error={errors.department}>
        <input className="field-input" autoComplete="off" maxLength={80} placeholder="e.g. Computer Science" value={values.department}
          onChange={set('department')} aria-invalid={invalid('department')} disabled={disabled} />
      </Field>
      <Field label="Date of birth" error={errors.dob}>
        <input className="field-input tnum" type="date" min="1950-01-02" max="2014-12-31" value={values.dob}
          onChange={set('dob')} aria-invalid={invalid('dob')} disabled={disabled} />
      </Field>
      <Field label="Location" error={errors.lodge} hint="Name of your lodge, or where you stay.">
        <input className="field-input" autoComplete="off" maxLength={80} placeholder="e.g. Grace Lodge" value={values.lodge}
          onChange={set('lodge')} aria-invalid={invalid('lodge')} disabled={disabled} />
      </Field>
      <Field label="Gate" error={errors.gate}>
        <select className="field-input" value={values.gate} onChange={set('gate')} aria-invalid={invalid('gate')} disabled={disabled}>
          <option value="">Choose…</option>
          {GATES.map((g) => <option key={g} value={g}>{GATE_LABELS[g]}</option>)}
        </select>
      </Field>
    </>
  )
}
