import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, BellRing } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { sendTestNotification } from '../../lib/push'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import { fetchRules, ruleProblem, updateRule, type ReminderRule } from './remindersApi'
import { fetchServiceTimes } from './api'
import { isAdmin } from '../../lib/types'
import { EVENT_LABELS, type EventKind, type ServiceTimes } from './types'

const selectCls = 'field-input !min-h-11 !w-auto !py-0 !text-sm'

/** When each reminder goes out. Executives and admins edit; everyone can test their phone. */
export default function RemindersPage() {
  const { member } = useAuth()
  const canEdit = isAdmin(member?.role)
  const [rules, setRules] = useState<ReminderRule[]>([])
  const [error, setError] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)

  const [times, setTimes] = useState<ServiceTimes | null>(null)
  // bumped when a change is refused or fails, so the time box snaps back to the saved value
  const [resetKey, setResetKey] = useState(0)

  useEffect(() => {
    fetchRules().then(setRules).catch((e: Error) => setError(e.message))
    fetchServiceTimes().then(setTimes).catch(() => undefined)
  }, [])

  async function change(kind: EventKind, patch: Partial<Omit<ReminderRule, 'event_kind'>>) {
    setError(null)
    const current = rules.find((r) => r.event_kind === kind)
    const problem = current && times ? ruleProblem({ ...current, ...patch }, times) : null
    if (problem) {
      setError(problem)
      setResetKey((k) => k + 1)
      return
    }
    try {
      const updated = await updateRule(kind, patch)
      setRules((rs) => rs.map((r) => (r.event_kind === kind ? updated : r)))
    } catch (e) {
      setError((e as Error).message)
      setResetKey((k) => k + 1)
    }
  }

  async function test() {
    setTesting(true)
    setTestResult(await sendTestNotification())
    setTesting(false)
  }

  return (
    <div className="flex flex-col gap-5">
      <Link to="/roster" className="caps flex min-h-11 items-center gap-1.5 self-start px-1 text-[0.75rem] text-ink-2">
        <ArrowLeft aria-hidden="true" size={15} /> Roster
      </Link>
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Reminders</h1>
      <p className="px-1 text-[0.95rem] text-ink-2">
        Everyone on a published roster gets a notification on their phone, with their unit.
        {!canEdit && ' Executives set these times.'}
      </p>
      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}

      <Coupon as="section" aria-label="Reminder schedule">
        <CouponHead><BellRing aria-hidden="true" size={14} strokeWidth={2.5} /> Schedule</CouponHead>
        <ul className="divide-y divide-dashed divide-rule">
          {rules.map((r) => {
            const label = EVENT_LABELS[r.event_kind]
            return (
              <li key={r.event_kind} className="px-4 py-3">
                <fieldset role="group" aria-label={`${label} reminder`} className={`flex flex-col gap-2 ${r.enabled ? '' : 'opacity-60'}`}>
                  <legend className="sr-only">{label} reminder</legend>
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold">{label}</p>
                    <label className="caps flex items-center gap-2 text-[0.75rem] text-ink-2">
                      <input type="checkbox" className="size-5 accent-[var(--color-navy)]" checked={r.enabled} disabled={!canEdit}
                        onChange={(e) => void change(r.event_kind, { enabled: e.target.checked })} />
                      On
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select aria-label="When" className={selectCls} value={String(r.days_before)} disabled={!canEdit || !r.enabled}
                      onChange={(e) => void change(r.event_kind, { days_before: Number(e.target.value) })}>
                      <option value="1">Day before</option>
                      <option value="0">Same day</option>
                    </select>
                    <span className="text-sm text-ink-2">at</span>
                    <input key={`${r.send_time}-${resetKey}`} type="time" aria-label="Time" className={`${selectCls} tnum`} defaultValue={r.send_time.slice(0, 5)} disabled={!canEdit || !r.enabled}
                      onBlur={(e) => {
                        if (e.target.value && e.target.value !== r.send_time.slice(0, 5)) void change(r.event_kind, { send_time: e.target.value })
                      }} />
                  </div>
                  <label className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                    And again
                    <select aria-label="Second reminder" className={selectCls} value={String(r.hours_before ?? '')} disabled={!canEdit || !r.enabled}
                      onChange={(e) => void change(r.event_kind, { hours_before: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">not again</option>
                      {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((h) => <option key={h} value={h}>{h} hour{h === 1 ? '' : 's'} before</option>)}
                    </select>
                  </label>
                </fieldset>
              </li>
            )
          })}
        </ul>
        <Perforation />
        <div className="flex flex-col gap-2 px-5 py-4">
          <button className="btn btn-ghost btn-sm" disabled={testing} onClick={() => void test()}>
            {testing ? 'Sending…' : 'Send me a test notification'}
          </button>
          {testResult && <p role="status" className="text-sm text-ink-2">{testResult}</p>}
        </div>
      </Coupon>
    </div>
  )
}
