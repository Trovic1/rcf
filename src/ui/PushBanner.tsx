import { useEffect, useState } from 'react'
import { BellRing, X } from 'lucide-react'
import { PUSH_EVENT, type PushDetail } from '../lib/pushEvents'

const VISIBLE_MS = 7000

/** Shows notifications that arrive while the app is open, since Android only lists them when the app is closed. */
export default function PushBanner() {
  const [note, setNote] = useState<PushDetail | null>(null)

  useEffect(() => {
    const onPush = (e: Event) => setNote((e as CustomEvent<PushDetail>).detail)
    window.addEventListener(PUSH_EVENT, onPush)
    return () => window.removeEventListener(PUSH_EVENT, onPush)
  }, [])

  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), VISIBLE_MS)
    return () => clearTimeout(t)
  }, [note])

  if (!note) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
      <div role="status" className="coupon stamp-press pointer-events-auto mx-auto flex max-w-xl items-start gap-3 !rounded-xl border-2 border-yellow px-4 py-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-md bg-navy text-yellow">
          <BellRing aria-hidden="true" size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-extrabold leading-snug [font-stretch:90%]">{note.title}</p>
          <p className="text-[0.92rem] text-ink-2">{note.body}</p>
        </div>
        <button aria-label="Dismiss notification" className="-m-1.5 grid size-11 shrink-0 place-items-center rounded-md text-ink-2" onClick={() => setNote(null)}>
          <X aria-hidden="true" size={16} />
        </button>
      </div>
    </div>
  )
}
