import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { CheckCircle2, MessageCircle, Plus } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { shareText } from '../../lib/share'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import Stamp from '../../ui/Stamp'
import { deleteAnnouncement, fetchAnnouncements, fetchMemberNames, fetchReadIds, fetchReceipts, markRead, type Announcement, type Receipt } from './api'
import ReadReceipt from './ReadReceipt'
import { isAdmin } from '../../lib/types'
import { announcementWhatsapp, audienceLabel, whenLabel } from './format'

export default function AnnouncementsPage() {
  const { member } = useAuth()
  const isExec = isAdmin(member?.role)
  const flash = (useLocation().state as { flash?: string } | null)?.flash
  const [items, setItems] = useState<Announcement[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [receipts, setReceipts] = useState<Map<string, Receipt>>(new Map())
  const [names, setNames] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    try {
      const [all, read] = await Promise.all([fetchAnnouncements(), fetchReadIds(member!.id)])
      setItems(all)
      if (isExec) {
        // read receipts are extra: the list still shows if they can't be loaded
        void (async () => {
          try {
            const [r, n] = await Promise.all([fetchReceipts(all.filter((a) => a.sent_at).map((a) => a.id)), fetchMemberNames()])
            setReceipts(r)
            setNames(n)
          } catch {
            // without receipts each announcement shows how many phones it reached
          }
        })()
      }
      // opening the list counts as reading everything sent
      for (const a of all) if (a.sent_at && !read.has(a.id)) void markRead(a.id, member!.id).catch(() => undefined)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [member, isExec])

  useEffect(() => {
    void load()
  }, [load])

  async function cancel(a: Announcement) {
    if (!window.confirm(`Cancel "${a.title}"? It won't be sent.`)) return
    try {
      await deleteAnnouncement(a.id)
      setItems((list) => list?.filter((x) => x.id !== a.id) ?? null)
    } catch (e) {
      setError((e as Error).message)
      void load() // show it as sent
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3 px-1">
        <h1 className="text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Announcements</h1>
        {isExec && (
          <Link to="/announcements/new" className="btn btn-primary btn-sm" aria-label="New announcement">
            <Plus aria-hidden="true" size={16} strokeWidth={3} /> New
          </Link>
        )}
      </div>

      {flash && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-ok/10 px-4 py-3 text-sm font-medium text-ok">
          <CheckCircle2 aria-hidden="true" size={16} /> {flash}
        </p>
      )}
      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}
      {items?.length === 0 && <p className="px-1 text-[0.95rem] text-ink-2">No announcements yet.</p>}

      {items?.map((a) => (
        <Coupon key={a.id} aria-label={a.title}>
          <CouponHead right={<span className="carbon text-[0.7rem] text-on-navy-2">{whenLabel(a)}</span>}>
            {audienceLabel(a.audience_units)}
          </CouponHead>
          <div className="relative flex flex-col gap-2 px-5 pb-4 pt-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[1.15rem] font-extrabold leading-snug [font-stretch:90%]">{a.title}</h2>
              {a.sent_at ? <Stamp label="Sent" tone="ok" className="shrink-0 text-[0.75rem]" /> : <Stamp label="Scheduled" className="shrink-0 text-[0.75rem]" />}
            </div>
            <p className="whitespace-pre-line text-[0.95rem]">{a.body}</p>
          </div>
          <Perforation />
          <div className="flex items-start justify-between gap-3 px-5 py-3">
            {isExec && a.sent_at ? <ReadReceipt announcement={a} receipt={receipts.get(a.id)} names={names} /> : <span />}
            <div className="flex shrink-0 items-center gap-2 self-start">
              {isExec && !a.sent_at && (
                <button className="btn btn-sm text-void [box-shadow:inset_0_0_0_2px_var(--color-void)]" aria-label={`Cancel ${a.title}`}
                  onClick={() => void cancel(a)}>Cancel</button>
              )}
              <button className="btn btn-ghost btn-sm" aria-label={`Share ${a.title} to WhatsApp`} onClick={() => void shareText(announcementWhatsapp(a))}>
                <MessageCircle aria-hidden="true" size={15} /> Share
              </button>
            </div>
          </div>
        </Coupon>
      ))}
    </div>
  )
}
