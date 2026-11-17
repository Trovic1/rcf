import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Megaphone, Plus } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { isAdmin } from '../../lib/types'
import Coupon, { CouponHead } from '../../ui/Coupon'
import { fetchAnnouncements, fetchReadIds, markRead, type Announcement } from './api'
import { whenLabel } from './format'

/** The latest sent announcements on Home, with unread marks. */
export default function AnnouncementsFeed() {
  const { member } = useAuth()
  const [items, setItems] = useState<Announcement[] | null>(null)
  const [read, setRead] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    if (!member) return
    Promise.all([fetchAnnouncements(20), fetchReadIds(member.id)])
      .then(([all, readIds]) => {
        setItems(all.filter((a) => a.sent_at).slice(0, 3))
        setRead(readIds)
      })
      .catch(() => setItems([]))
  }, [member])

  function toggle(a: Announcement) {
    setOpen((o) => (o === a.id ? null : a.id))
    if (!read.has(a.id) && member) {
      setRead((r) => new Set(r).add(a.id))
      void markRead(a.id, member.id).catch(() => undefined)
    }
  }

  const unread = items?.filter((a) => !read.has(a.id)).length ?? 0

  return (
    <Coupon as="section" aria-label="Announcements">
      <CouponHead right={
        <span className="-my-2.5 flex items-center gap-4">
          {isAdmin(member?.role) && (
            <Link to="/announcements/new" className="caps inline-flex min-h-11 items-center gap-1 text-[0.75rem] text-yellow underline" aria-label="New announcement">
              <Plus aria-hidden="true" size={13} strokeWidth={3} /> New
            </Link>
          )}
          <Link to="/announcements" className="caps inline-flex min-h-11 items-center text-[0.75rem] text-yellow underline">All</Link>
        </span>
      }>
        <Megaphone aria-hidden="true" size={14} strokeWidth={2.5} /> Announcements
        {unread > 0 && <span className="carbon rounded bg-yellow px-1.5 text-[0.75rem] !text-navy">{unread}</span>}
      </CouponHead>
      {items === null ? (
        <p className="px-5 py-4 text-sm text-ink-2">Loading…</p>
      ) : items.length === 0 ? (
        <p className="px-5 py-4 text-[0.95rem] text-ink-2">No announcements yet.</p>
      ) : (
        <ul className="divide-y divide-dashed divide-rule">
          {items.map((a) => (
            <li key={a.id}>
              <button className="flex w-full flex-col gap-1 px-5 py-3 text-left" aria-expanded={open === a.id} onClick={() => toggle(a)}>
                <span className="flex items-center justify-between gap-3">
                  <span className={`truncate ${read.has(a.id) ? 'font-semibold' : 'font-extrabold'}`}>{a.title}</span>
                  {!read.has(a.id) && <span className="tabcap caps shrink-0 bg-yellow text-navy">New</span>}
                </span>
                <span className="carbon text-[0.75rem]">{whenLabel(a)}</span>
                {open === a.id && <span className="whitespace-pre-line pt-1 text-[0.95rem] text-ink">{a.body}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Coupon>
  )
}
