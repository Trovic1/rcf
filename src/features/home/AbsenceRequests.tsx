import { useCallback, useEffect, useState } from 'react'
import { Check, UserX, X } from 'lucide-react'
import Coupon, { CouponHead } from '../../ui/Coupon'
import { lagosTime, ticketDate } from '../../ui/format'
import { listMembers } from '../admin/api'
import { decideAbsence, fetchPendingRequests, type AbsenceRequest } from '../roster/attendanceApi'
import { eventLabel } from '../roster/types'

/** Approvers only: "can't make it" requests waiting for an answer. Hidden when there are none. */
export default function AbsenceRequests() {
  const [requests, setRequests] = useState<AbsenceRequest[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [denying, setDenying] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setRequests(await fetchPendingRequests())
    } catch {
      // the card is extra: it just stays hidden
    }
  }, [])

  useEffect(() => {
    void load()
    listMembers().then((ms) => setNames(Object.fromEntries(ms.map((m) => [m.id, m.full_name])))).catch(() => {})
  }, [load])

  async function decide(r: AbsenceRequest, decision: 'accepted' | 'denied') {
    const key = `${r.event_id}:${r.member_id}`
    setBusy(key)
    setError(null)
    try {
      await decideAbsence(r.event_id, r.member_id, decision, decision === 'denied' ? note : '')
      setDenying(null)
      setNote('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
      void load()
    }
  }

  if (!requests.length) return null
  return (
    <Coupon as="section" aria-label="Can't-make-it requests">
      <CouponHead right={<span className="carbon text-[0.75rem] !text-yellow">{requests.length} waiting</span>}>
        <UserX aria-hidden="true" size={14} strokeWidth={2.5} /> Can't make it: requests
      </CouponHead>
      {error && <p role="alert" className="px-5 pt-3 text-sm font-medium text-void">{error}</p>}
      <ul className="divide-y divide-dashed divide-rule">
        {requests.map((r) => {
          const key = `${r.event_id}:${r.member_id}`
          const who = names[r.member_id] ?? 'A member'
          return (
            <li key={key} className="flex flex-col gap-2 px-5 py-3">
              <div>
                <p className="font-semibold">{who}</p>
                <p className="carbon text-[0.75rem]">{eventLabel(r.event)} · {ticketDate(new Date(r.event.starts_at))} {lagosTime(r.event.starts_at)}</p>
                <p className="mt-1 text-[0.92rem]">Reason: {r.reason}</p>
              </div>
              {denying === key ? (
                <div className="flex flex-col gap-2">
                  <input className="field-input !min-h-11 !text-sm" maxLength={200} placeholder="Note for them (optional)" aria-label={`Note for ${who}`}
                    value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
                  <div className="grid grid-cols-2 gap-2">
                    <button className="btn btn-ghost btn-sm" disabled={busy === key} onClick={() => { setDenying(null); setNote('') }}>Back</button>
                    <button className="btn btn-sm bg-void text-white" disabled={busy === key} onClick={() => void decide(r, 'denied')}>Deny</button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button className="btn btn-primary btn-sm" disabled={busy === key} aria-label={`Accept ${who}'s request`} onClick={() => void decide(r, 'accepted')}>
                    <Check aria-hidden="true" size={15} strokeWidth={3} /> Accept
                  </button>
                  <button className="btn btn-ghost btn-sm !text-void" disabled={busy === key} aria-label={`Deny ${who}'s request`} onClick={() => setDenying(key)}>
                    <X aria-hidden="true" size={15} strokeWidth={3} /> Deny
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Coupon>
  )
}
