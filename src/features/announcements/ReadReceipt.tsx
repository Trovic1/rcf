import { useState } from 'react'
import { BellRing, ChevronDown, Eye } from 'lucide-react'
import { lagosTime } from '../../ui/format'
import { nudgeUnread, type Announcement, type Receipt } from './api'

const HOUR = 3_600_000

/** Executives/admins: "Read by 12 of 20", who hasn't read it yet, and a one-tap reminder to them. */
export default function ReadReceipt({ announcement, receipt, names }: {
  announcement: Announcement
  receipt: Receipt | undefined
  names: Record<string, string>
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [nudgedAt, setNudgedAt] = useState(announcement.nudged_at ?? null)
  if (!receipt) return <span className="text-sm text-ink-2">Reached {announcement.recipients} {announcement.recipients === 1 ? 'phone' : 'phones'}</span>

  const read = new Set(receipt.readers)
  const total = receipt.recipients.length
  // announcements from before recipients were recorded: only the readers are known
  if (!total) return <span className="text-sm text-ink-2"><Eye aria-hidden="true" size={14} className="mr-1 inline" />Read by {receipt.readers.length}</span>

  const unread = receipt.recipients.filter((m) => !read.has(m))
  const readCount = total - unread.length
  const waitUntil = nudgedAt ? Date.parse(nudgedAt) + HOUR : 0
  const canNudge = unread.length > 0 && Date.now() >= waitUntil

  async function nudge() {
    setBusy(true)
    setNote(null)
    try {
      const r = await nudgeUnread(announcement.id)
      setNudgedAt(r.nudgedAt)
      setNote(r.sent ? `Reminded ${r.sent} ${r.sent === 1 ? 'member' : 'members'}.` : "None of them have notifications on, so nobody could be reminded.")
    } catch (e) {
      setNote((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <button className="flex min-h-11 items-center gap-1.5 self-start text-sm text-ink-2" aria-expanded={open}
        onClick={() => setOpen((o) => !o)}>
        <Eye aria-hidden="true" size={14} />
        <span>Read by <span className="carbon">{readCount}</span> of <span className="carbon">{total}</span></span>
        {unread.length > 0 && <ChevronDown aria-hidden="true" size={14} className={open ? 'rotate-180' : ''} />}
      </button>
      {open && unread.length > 0 && (
        <div className="flex flex-col gap-2 rounded-md bg-stock px-3 py-2.5">
          <p className="caps text-[0.75rem] text-ink-2">Not read yet</p>
          <p className="text-sm">{unread.map((m) => names[m] ?? 'Member').sort().join(', ')}</p>
          <button className="btn btn-navy btn-sm self-start" disabled={busy || !canNudge} onClick={() => void nudge()}>
            <BellRing aria-hidden="true" size={14} /> {busy ? 'Sending…' : `Remind ${unread.length}`}
          </button>
          {!canNudge && nudgedAt && <p className="text-sm text-ink-2">Reminded at {lagosTime(nudgedAt)}. You can remind again from {lagosTime(new Date(waitUntil).toISOString())}.</p>}
          {note && <p role="status" className="text-sm text-ink">{note}</p>}
        </div>
      )}
    </div>
  )
}
