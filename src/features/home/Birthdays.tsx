import { useEffect, useState } from 'react'
import { Cake, Pencil } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { birthdayLabel, birthdayProblem, upcomingBirthdays, type WithBirthday } from '../../lib/birthday'
import BirthdayPicker from '../../ui/BirthdayPicker'
import Coupon, { CouponHead } from '../../ui/Coupon'
import { fetchBirthdays, saveMyBirthday } from './birthdaysApi'

function whenLabel(inDays: number): string {
  if (inDays === 0) return 'Today 🎉'
  if (inDays === 1) return 'Tomorrow'
  return `In ${inDays} days`
}

/** Today's and this week's birthdays. Hidden when there are none. */
export function BirthdaysCard() {
  const [list, setList] = useState<Array<{ member: WithBirthday; inDays: number }>>([])
  useEffect(() => {
    let live = true
    fetchBirthdays().then((all) => live && setList(upcomingBirthdays(all))).catch(() => {})
    return () => { live = false }
  }, [])
  if (!list.length) return null
  return (
    <Coupon aria-label="Birthdays">
      <CouponHead><Cake aria-hidden="true" size={14} strokeWidth={2.5} /> Birthdays</CouponHead>
      <ul className="divide-y divide-dashed divide-rule">
        {list.map(({ member, inDays }) => (
          <li key={member.id} className="flex items-center justify-between gap-3 px-5 py-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{member.full_name}</p>
              <p className="carbon text-[0.75rem]">{birthdayLabel(member.birth_month!, member.birth_day!)}</p>
            </div>
            <span className={`caps shrink-0 text-[0.75rem] ${inDays === 0 ? 'text-carbon' : 'text-ink-2'}`}>{whenLabel(inDays)}</span>
          </li>
        ))}
      </ul>
    </Coupon>
  )
}

/** The member's own birthday on their Member pass: shown, added or changed. */
export function MyBirthday() {
  const { member, patchMember } = useAuth()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState({ month: '', day: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!member) return null
  const has = member.birth_month != null && member.birth_day != null

  function open() {
    setValue({ month: has ? String(member!.birth_month) : '', day: has ? String(member!.birth_day) : '' })
    setError(null)
    setEditing(true)
  }

  async function save() {
    const problem = birthdayProblem(value.month, value.day)
    if (problem) {
      setError(problem)
      return
    }
    const month = value.month ? Number(value.month) : null
    const day = value.day ? Number(value.day) : null
    setBusy(true)
    setError(null)
    try {
      await saveMyBirthday(month, day)
      patchMember({ birth_month: month, birth_day: day })
      setEditing(false)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-3 px-5 pb-4 pt-3">
        <BirthdayPicker label="Birthday" month={value.month} day={value.day} error={error} disabled={busy} onChange={setValue} />
        <p className="-mt-1 text-sm text-ink-2">Only the day and month. The team sees it, and gets a reminder on the day.</p>
        <div className="grid grid-cols-2 gap-3">
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    )
  }
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3">
      <span className="caps text-[0.75rem] text-ink-2">Birthday</span>
      <button className="flex min-h-11 items-center gap-1.5 text-[0.9rem]" onClick={open}
        aria-label={has ? 'Change your birthday' : 'Add your birthday'}>
        {has ? <span className="carbon">{birthdayLabel(member.birth_month!, member.birth_day!)}</span> : <span className="caps text-[0.75rem] text-carbon underline">Add</span>}
        <Pencil aria-hidden="true" size={13} className="text-ink-2" />
      </button>
    </div>
  )
}
