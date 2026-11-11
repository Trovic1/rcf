import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Camera, CheckCircle2, RotateCcw, TriangleAlert } from 'lucide-react'
import Coupon, { CouponHead } from '../../ui/Coupon'
import Stamp from '../../ui/Stamp'
import { lagosTime, ticketDate } from '../../ui/format'
import { faultPhotoUrl, fetchFaults, setFaultStatus, type FaultReport } from './faultsApi'

/** Reported faults: open ones for everyone to see, executives/admins mark them fixed. */
export default function FaultsList({ canFix, equipmentNames, memberNames }: {
  canFix: boolean
  equipmentNames: Record<string, string>
  memberNames: Record<string, string>
}) {
  const [faults, setFaults] = useState<FaultReport[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = () => fetchFaults().then(setFaults).catch((e: Error) => setError(e.message))
  useEffect(() => {
    void load()
  }, [])

  async function change(f: FaultReport, status: FaultReport['status']) {
    setBusy(f.id)
    setError(null)
    try {
      await setFaultStatus(f.id, status)
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function openPhoto(path: string) {
    if (Capacitor.isNativePlatform()) {
      // in the Android app an outside link is handed to Android, which shows the photo
      try {
        const a = document.createElement('a')
        a.href = await faultPhotoUrl(path)
        a.click()
      } catch (e) {
        setError((e as Error).message)
      }
      return
    }
    // website: open the tab first (browsers only allow it straight after the tap), then point it at the photo
    const tab = window.open('', '_blank')
    try {
      const url = await faultPhotoUrl(path)
      if (tab) tab.location.href = url
      else window.location.href = url
    } catch (e) {
      tab?.close()
      setError((e as Error).message)
    }
  }

  if (faults === null && !error) return null
  const open = (faults ?? []).filter((f) => f.status === 'open')
  const fixed = (faults ?? []).filter((f) => f.status === 'fixed')

  return (
    <Coupon as="section" aria-label="Faults">
      <CouponHead right={<span className="carbon text-[0.75rem] !text-yellow">{open.length} open</span>}>
        <TriangleAlert aria-hidden="true" size={14} strokeWidth={2.5} /> Faults
      </CouponHead>
      {error && <p role="alert" className="px-5 pt-3 text-sm font-medium text-void">{error}</p>}
      {open.length === 0 && <p className="px-5 py-4 text-[0.95rem] text-ink-2">No open faults. Report one if something isn't working.</p>}
      <ul className="divide-y divide-dashed divide-rule">
        {[...open, ...fixed].map((f) => (
          <li key={f.id} className={`flex flex-col gap-1.5 px-5 py-3 ${f.status === 'fixed' ? 'opacity-70' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold leading-snug">{f.title}</p>
                <p className="text-[0.85rem] text-ink-2">
                  {f.equipment_id && equipmentNames[f.equipment_id] ? `${equipmentNames[f.equipment_id]} · ` : ''}
                  {memberNames[f.reported_by] ?? 'A member'} · <span className="carbon text-[0.75rem]">{ticketDate(new Date(f.created_at))} {lagosTime(f.created_at)}</span>
                </p>
              </div>
              {f.status === 'fixed' && <Stamp label="Fixed" tone="ok" className="shrink-0 text-[0.7rem]" />}
            </div>
            {f.details && <p className="whitespace-pre-line text-[0.92rem]">{f.details}</p>}
            {f.status === 'fixed' && f.fixed_at && (
              <p className="text-[0.85rem] text-ink-2">Fixed by {(f.fixed_by && memberNames[f.fixed_by]) || 'an admin'}, {ticketDate(new Date(f.fixed_at))}</p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {f.photo_path && (
                <button className="caps flex min-h-11 items-center gap-1 text-[0.75rem] text-carbon underline" onClick={() => void openPhoto(f.photo_path!)}>
                  <Camera aria-hidden="true" size={14} /> Photo
                </button>
              )}
              {canFix && f.status === 'open' && (
                <button className="caps flex min-h-11 items-center gap-1 text-[0.75rem] text-ok underline" disabled={busy === f.id}
                  aria-label={`Mark ${f.title} fixed`} onClick={() => void change(f, 'fixed')}>
                  <CheckCircle2 aria-hidden="true" size={14} /> Mark fixed
                </button>
              )}
              {canFix && f.status === 'fixed' && (
                <button className="caps flex min-h-11 items-center gap-1 text-[0.75rem] text-ink-2 underline" disabled={busy === f.id}
                  aria-label={`Reopen ${f.title}`} onClick={() => void change(f, 'open')}>
                  <RotateCcw aria-hidden="true" size={14} /> Reopen
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Coupon>
  )
}
