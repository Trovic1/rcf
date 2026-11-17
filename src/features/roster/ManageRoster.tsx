import { useState } from 'react'
import { Church, Send, Shuffle, Trash2, UserPlus } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { FIXED_UNIT_LEVEL, UNITS, UNIT_LABELS, type Level, type Unit } from '../../lib/types'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import Stamp from '../../ui/Stamp'
import { lagosDayKey, lagosTime, ticketDate } from '../../ui/format'
import {
  addAssignment, createDraftWeek, deleteWeek, fetchNorthgateCounts, fetchPreviousAssignments, fetchServiceTimes, publishWeek, replaceAssignments,
  setEventTime, updateAssignment, type RosterMember, type WeekData,
} from './api'
import { northgateWarnings, pickNorthgate, shuffleWeek, type DraftAssignment } from './shuffle'
import { lagosInstant, weekEvents } from './weeks'
import WeekServices from './WeekServices'
import { EVENT_LABELS, forEveryone } from './types'

const selectCls = 'field-input !min-h-11 !w-auto !py-0 !text-sm'

const DELETE_WARNING =
  'This week is already published. Deleting it removes the roster for everyone, plus any attendance recorded and "can\'t make it" notes for its services. Delete anyway?'

/** Executive tools for a week: create from a shuffle, edit units and Northgate, set the meeting time, publish. */
export default function ManageRoster({ weekStart, data, members, onChange }: {
  weekStart: string
  data: WeekData
  members: RosterMember[]
  onChange: () => Promise<void>
}) {
  const { member } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [justPublished, setJustPublished] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChange()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function create() {
    const [previous, times, counts] = await Promise.all([fetchPreviousAssignments(weekStart), fetchServiceTimes(), fetchNorthgateCounts(weekStart)])
    const northgate = new Set(pickNorthgate(members, counts))
    const drafts = shuffleWeek(members, previous).map((d) => ({ ...d, northgate: northgate.has(d.member_id) }))
    await createDraftWeek(weekStart, member!.id, drafts, weekEvents(weekStart, times, times.meeting_time))
  }

  async function repickNorthgate() {
    if (published && !window.confirm('This week is already published. Pick a new random Northgate team anyway?')) return
    const onWeek = new Set(data.assignments.map((a) => a.member_id))
    const northgate = new Set(pickNorthgate(members.filter((m) => onWeek.has(m.id)), await fetchNorthgateCounts(weekStart)))
    await replaceAssignments(weekStart, data.assignments.map((a) => ({ member_id: a.member_id, unit: a.unit, northgate: northgate.has(a.member_id) })))
  }

  async function reshuffle() {
    const warning = published
      ? 'This week is already published. Everyone in 100–300L gets a new unit, so posts will change for people who have already seen theirs. Reshuffle anyway?'
      : 'Reshuffle everyone in 100–300L? Your manual changes will be replaced.'
    if (!window.confirm(warning)) return
    const previous = await fetchPreviousAssignments(weekStart)
    const keepNorthgate = new Set(data.assignments.filter((a) => a.northgate).map((a) => a.member_id))
    const drafts = shuffleWeek(members, previous).map((d) => ({ ...d, northgate: keepNorthgate.has(d.member_id) }))
    await replaceAssignments(weekStart, drafts)
  }

  /** A member approved after the week was made goes to the least-filled unit (or their fixed unit / none). */
  function placeLateMember(m: RosterMember): DraftAssignment {
    if (m.level === FIXED_UNIT_LEVEL && m.unit) return { member_id: m.id, unit: m.unit, northgate: false }
    if (m.level === 500) return { member_id: m.id, unit: null, northgate: false }
    const count = (u: Unit) => data.assignments.filter((a) => a.unit === u).length
    return { member_id: m.id, unit: [...UNITS].sort((a, b) => count(a) - count(b))[0], northgate: false }
  }

  if (!data.week) {
    return (
      <section aria-label="Manage roster" className="flex flex-col gap-3">
        {error && <p role="alert" className="text-sm font-medium text-void">{error}</p>}
        <button className="btn btn-primary w-full" disabled={busy || members.length === 0} onClick={() => void run(create)}>
          <Shuffle aria-hidden="true" size={17} strokeWidth={2.5} /> Create this week's roster
        </button>
        <p className="px-1 text-sm text-ink-2">400L stay in their units, 100–300L are shuffled evenly (no repeat of last week), and 500L are free. Northgate gets 3 at random (one 500L and two from 200–400L, whoever has gone least first). You can change anything before publishing.</p>
      </section>
    )
  }

  const levels = Object.fromEntries(members.map((m) => [m.id, m.level])) as Record<string, Level>
  const names = Object.fromEntries(members.map((m) => [m.id, m.full_name]))
  const warnings = northgateWarnings(data.assignments, levels, names)
  // the meeting and setup: their time can be changed for this week (each keeps its own day)
  const everyoneEvents = data.events.filter((e) => forEveryone(e.kind)).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const assigned = new Set(data.assignments.map((a) => a.member_id))
  const late = members.filter((m) => !assigned.has(m.id))
  const rows = members.filter((m) => assigned.has(m.id))
  const published = data.week.status === 'published'

  return (
    <section aria-label="Manage roster" className="flex flex-col gap-3">
      <h2 className="flex items-center justify-between px-1 text-lg font-bold [font-stretch:90%]">
        Manage roster
        {published
          ? <Stamp label="Published" tone="ok" press={justPublished} className="text-[0.75rem]" />
          : <Stamp label="Draft" className="text-[0.75rem]" />}
      </h2>
      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}

      <Coupon as="div">
        <CouponHead>Units & Northgate</CouponHead>
        <ul className="divide-y divide-dashed divide-rule">
          {rows.map((m) => {
            const a = data.assignments.find((x) => x.member_id === m.id)!
            return (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{m.full_name}</p>
                  <p className="carbon text-[0.72rem]">{m.level}L</p>
                </div>
                {m.level === 500 ? (
                  <span className="text-sm text-ink-2">Any unit</span>
                ) : (
                  <select aria-label={`Unit for ${m.full_name}`} className={selectCls} value={a.unit ?? ''} disabled={busy}
                    onChange={(e) => void run(() => updateAssignment(weekStart, m.id, { unit: e.target.value as Unit }))}>
                    {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
                  </select>
                )}
                <label className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" aria-label={`Northgate: ${m.full_name}`} className="size-5 accent-[var(--color-navy)]"
                    checked={a.northgate} disabled={busy}
                    onChange={(e) => void run(() => updateAssignment(weekStart, m.id, { northgate: e.target.checked }))} />
                  <span className="caps text-[0.75rem] text-ink-2">NG</span>
                </label>
              </li>
            )
          })}
        </ul>
        {warnings.length > 0 && (
          <div className="flex flex-col gap-1 bg-yellow/25 px-4 py-3">
            {warnings.map((w) => <p key={w} className="text-sm font-medium text-ink">{w}</p>)}
          </div>
        )}
        {late.length > 0 && (
          <>
            <Perforation />
            <div className="flex flex-col gap-2 px-4 py-3">
              <p className="caps text-[0.75rem] text-ink-2">Not on this week yet</p>
              {late.map((m) => (
                <button key={m.id} className="btn btn-ghost btn-sm justify-start" disabled={busy}
                  onClick={() => void run(() => addAssignment(weekStart, placeLateMember(m)))}>
                  <UserPlus aria-hidden="true" size={15} /> Add {m.full_name}
                </button>
              ))}
            </div>
          </>
        )}
      </Coupon>

      <WeekServices weekStart={weekStart} events={data.events} published={published} busy={busy} run={(a) => void run(a)} />

      {everyoneEvents.map((ev) => (
        <Coupon as="div" key={ev.id}>
          <CouponHead>{EVENT_LABELS[ev.kind]} · {ticketDate(new Date(ev.starts_at))}</CouponHead>
          <label className="flex items-center justify-between gap-3 px-5 py-3">
            <span className="text-[0.95rem]">Start time</span>
            <input type="time" aria-label={`${EVENT_LABELS[ev.kind]} time`} className="field-input tnum !w-36" defaultValue={lagosTime(ev.starts_at)} disabled={busy}
              onBlur={(e) => {
                const value = e.target.value
                if (value && value !== lagosTime(ev.starts_at)) void run(() => setEventTime(ev.id, lagosInstant(lagosDayKey(ev.starts_at), value)))
              }} />
          </label>
        </Coupon>
      ))}

      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run(reshuffle)}>
          <Shuffle aria-hidden="true" size={15} /> Reshuffle units
        </button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run(repickNorthgate)}>
          <Church aria-hidden="true" size={15} /> New Northgate team
        </button>
        {published ? (
          <button className="btn btn-ghost btn-sm col-span-2 !text-void" disabled={busy}
            onClick={() => window.confirm(DELETE_WARNING) && void run(() => deleteWeek(weekStart))}>
            <Trash2 aria-hidden="true" size={15} /> Delete week
          </button>
        ) : (
          <button className="btn btn-primary btn-sm col-span-2" disabled={busy}
            onClick={() => void run(async () => { await publishWeek(weekStart, member!.id); setJustPublished(true) })}>
            <Send aria-hidden="true" size={15} /> Publish
          </button>
        )}
      </div>
    </section>
  )
}
