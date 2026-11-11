import { useEffect, useState } from 'react'
import { BellRing, Share, X } from 'lucide-react'
import { enableWebPush, webPushState, type WebPushState } from '../lib/webPush'

const DISMISS_KEY = 'rcf.webpush.dismissed'
const DISMISS_DAYS = 7

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0)
    return Date.now() - at < DISMISS_DAYS * 86_400_000
  } catch {
    return false
  }
}

/** Website only: invites the member to turn on duty reminders (iPhone: first add OC-HUB to the Home Screen). */
export default function WebPushPrompt() {
  const [state, setState] = useState<WebPushState | null>(null)
  const [hidden, setHidden] = useState(dismissedRecently)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    webPushState().then((s) => live && setState(s)).catch(() => {})
    return () => { live = false }
  }, [])

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      // still hidden for this visit
    }
    setHidden(true)
  }

  async function turnOn() {
    setBusy(true)
    setNote(null)
    try {
      const next = await enableWebPush()
      setState(next)
      if (next === 'denied') setNote('Notifications are blocked for OC-HUB. Allow them in your phone settings to get reminders.')
    } catch (e) {
      setNote((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (hidden || (state !== 'off' && state !== 'needs-install' && !note)) return null
  return (
    <div role="region" aria-label="Reminders on this phone" className="border-b-2 border-yellow bg-coupon">
      <div className="mx-auto flex max-w-xl items-start gap-3 px-5 py-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-md bg-navy text-yellow">
          <BellRing aria-hidden="true" size={17} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {state === 'needs-install' ? (
            <p className="text-[0.92rem] leading-snug">
              <span className="block font-bold">Get duty reminders on your iPhone</span>
              Tap <Share aria-label="Share" size={14} className="inline align-[-2px]" /> Share, then <b>Add to Home Screen</b>. Open OC-HUB from your Home Screen and turn reminders on there.
            </p>
          ) : (
            <>
              <p className="text-[0.92rem] leading-snug">
                <span className="block font-bold">Get duty reminders on this phone</span>
                Roster reminders, announcements and alerts, like the Android app.
              </p>
              {state === 'off' && (
                <button className="btn btn-primary btn-sm self-start" disabled={busy} onClick={() => void turnOn()}>
                  {busy ? 'Turning on…' : 'Turn on reminders'}
                </button>
              )}
            </>
          )}
          {note && <p role="status" className="text-sm text-ink-2">{note}</p>}
        </div>
        <button aria-label="Not now" className="-m-1.5 grid size-11 shrink-0 place-items-center rounded-md text-ink-2" onClick={dismiss}>
          <X aria-hidden="true" size={16} />
        </button>
      </div>
    </div>
  )
}
