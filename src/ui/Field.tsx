import type { ReactNode } from 'react'

/** A labelled form control: tab-cap label, the control, then an error line. */
export default function Field({ label, error, hint, children }: {
  label: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="caps text-[0.7rem] text-ink-2">{label}</span>
      {children}
      {error ? (
        <span className="text-sm font-medium text-void">{error}</span>
      ) : (
        hint && <span className="text-sm text-ink-2">{hint}</span>
      )}
    </label>
  )
}
