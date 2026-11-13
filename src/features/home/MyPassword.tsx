import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import ChangePasswordForm from '../auth/ChangePasswordForm'

/** "Change password" on the Member pass. */
export default function MyPassword() {
  const [editing, setEditing] = useState(false)
  const [done, setDone] = useState(false)
  if (editing) {
    return (
      <div className="px-5 pb-4 pt-3">
        <ChangePasswordForm onCancel={() => setEditing(false)} onDone={() => { setEditing(false); setDone(true) }} />
      </div>
    )
  }
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3">
      <span className="caps text-[0.75rem] text-ink-2">Password</span>
      <span className="flex items-center gap-3">
        {done && <span role="status" className="text-sm text-ok">Changed</span>}
        <button className="caps flex min-h-11 items-center gap-1.5 text-[0.75rem] text-carbon underline" onClick={() => { setDone(false); setEditing(true) }}>
          <KeyRound aria-hidden="true" size={14} /> Change
        </button>
      </span>
    </div>
  )
}
