import { useId } from 'react'
import { MONTH_NAMES, daysInMonth } from '../lib/birthday'

/** Day + month selects for a birthday (no year). Empty strings mean "not set". */
export default function BirthdayPicker({ month, day, onChange, error, disabled = false, label = 'Birthday (optional)' }: {
  month: string
  day: string
  onChange: (next: { month: string; day: string }) => void
  error?: string | null
  disabled?: boolean
  label?: string
}) {
  const id = useId()
  const days = daysInMonth(Number(month) || 1)
  return (
    <fieldset className="flex flex-col gap-1.5" aria-describedby={error ? `${id}-err` : undefined}>
      <legend className="caps mb-1.5 text-[0.75rem] text-ink-2">{label}</legend>
      <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
        <select aria-label="Birthday day" className="field-input tnum" value={day} disabled={disabled}
          aria-invalid={error ? true : undefined} onChange={(e) => onChange({ month, day: e.target.value })}>
          <option value="">Day</option>
          {Array.from({ length: days }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select aria-label="Birthday month" className="field-input" value={month} disabled={disabled}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            const m = e.target.value
            // keep the day only if the new month has it (e.g. 31, then February: the day is cleared)
            const fits = !day || !m || Number(day) <= daysInMonth(Number(m))
            onChange({ month: m, day: fits ? day : '' })
          }}>
          <option value="">Month</option>
          {MONTH_NAMES.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </select>
      </div>
      {error && <span id={`${id}-err`} className="text-sm font-medium text-void">{error}</span>}
    </fieldset>
  )
}
