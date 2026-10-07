import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import Coupon, { CouponHead } from '../../ui/Coupon'
import { lagosYearMonth } from '../../ui/format'
import { monthLabel, monthRange } from '../power/calc'
import { fetchRosterMembers, type RosterMember } from './api'
import { fetchTally, type TallyRow } from './attendanceApi'

/** Absences and excused per member for a month. */
export default function AttendanceRecordPage() {
  const current = lagosYearMonth()
  const [ym, setYm] = useState(current)
  const [members, setMembers] = useState<RosterMember[]>([])
  const [tally, setTally] = useState<{ events: number; rows: TallyRow[] }>({ events: 0, rows: [] })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchRosterMembers().then(setMembers).catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    const { start, end } = monthRange(ym.year, ym.month)
    fetchTally(start.toISOString(), end.toISOString()).then(setTally).catch((e: Error) => setError(e.message))
  }, [ym])

  const step = (delta: number) =>
    setYm(({ year, month }) => {
      const m = month + delta
      return m < 1 ? { year: year - 1, month: 12 } : m > 12 ? { year: year + 1, month: 1 } : { year, month: m }
    })

  const rows = members
    .map((m) => ({ member: m, ...(tally.rows.find((r) => r.member_id === m.id) ?? { absent: 0, excused: 0 }) }))
    .sort((a, b) => b.absent - a.absent || b.excused - a.excused || a.member.full_name.localeCompare(b.member.full_name))
  const isCurrent = ym.year === current.year && ym.month === current.month

  return (
    <div className="flex flex-col gap-5">
      <Link to="/roster" className="caps flex items-center gap-1.5 px-1 text-[0.75rem] text-ink-2">
        <ArrowLeft aria-hidden="true" size={15} /> Roster
      </Link>
      <div className="flex items-center justify-between gap-2 px-1">
        <button aria-label="Previous month" className="grid size-10 place-items-center rounded-md hover:bg-white" onClick={() => step(-1)}>
          <ChevronLeft aria-hidden="true" size={20} />
        </button>
        <h1 className="text-center text-[1.4rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Attendance · {monthLabel(ym.year, ym.month)}</h1>
        <button aria-label="Next month" className="grid size-10 place-items-center rounded-md hover:bg-white disabled:opacity-30" disabled={isCurrent} onClick={() => step(1)}>
          <ChevronRight aria-hidden="true" size={20} />
        </button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}
      <p className="px-1 text-sm text-ink-2">{tally.events} {tally.events === 1 ? 'register' : 'registers'} taken this month.</p>

      <Coupon as="section" aria-label="Attendance record">
        <CouponHead>Record</CouponHead>
        <table className="w-full text-left">
          <thead>
            <tr className="caps text-[0.66rem] text-ink-2">
              <th className="px-4 py-2 font-[inherit]">Member</th>
              <th className="px-2 py-2 text-right font-[inherit]">Absent</th>
              <th className="px-4 py-2 text-right font-[inherit]">Excused</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-rule">
            {rows.map((r) => (
              <tr key={r.member.id}>
                <td className="px-4 py-2.5 font-semibold">{r.member.full_name}</td>
                <td className={`carbon px-2 py-2.5 text-right ${r.absent > 0 ? '!text-void' : ''}`}>{r.absent}</td>
                <td className="carbon px-4 py-2.5 text-right">{r.excused}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Coupon>
    </div>
  )
}
