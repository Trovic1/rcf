import { cloneElement, useId, type ReactElement } from 'react'

/** A labelled form control: tab-cap label, the control, then an error or hint line. */
export default function Field({ label, error, hint, children }: {
  label: string
  error?: string
  hint?: string
  children: ReactElement<{ id?: string; 'aria-describedby'?: string }>
}) {
  const id = useId()
  const noteId = `${id}-note`
  const note = error ?? hint
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="caps text-[0.75rem] text-ink-2">{label}</label>
      {cloneElement(children, { id, 'aria-describedby': note ? noteId : undefined })}
      {note && (
        <span id={noteId} className={error ? 'text-sm font-medium text-void' : 'text-sm text-ink-2'}>{note}</span>
      )}
    </div>
  )
}
