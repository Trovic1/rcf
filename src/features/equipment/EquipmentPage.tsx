import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Boxes, CheckCircle2, Plus, Search, TriangleAlert } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { isAdmin, UNIT_LABELS, UNITS, type Unit } from '../../lib/types'
import Coupon, { CouponField, CouponHead } from '../../ui/Coupon'
import { fetchEquipment, total, type Equipment } from './api'
import FaultsList from './FaultsList'
import { listMembers } from '../admin/api'

type Filter = 'all' | Unit | 'general'

/** Counts as a small bar: working (green), needs repair (yellow), damaged (red). */
export function CountBar({ item }: { item: Pick<Equipment, 'working' | 'needs_repair' | 'damaged'> }) {
  const all = total(item) || 1
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-stock" aria-hidden="true">
      <span className="bg-ok" style={{ width: `${(item.working / all) * 100}%` }} />
      <span className="bg-yellow" style={{ width: `${(item.needs_repair / all) * 100}%` }} />
      <span className="bg-void" style={{ width: `${(item.damaged / all) * 100}%` }} />
    </div>
  )
}

export default function EquipmentPage() {
  const { member } = useAuth()
  const canEdit = isAdmin(member?.role)
  const [items, setItems] = useState<Equipment[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const flash = (useLocation().state as { flash?: string } | null)?.flash

  const [memberNames, setMemberNames] = useState<Record<string, string>>({})

  useEffect(() => {
    fetchEquipment().then(setItems).catch((e: Error) => setError(e.message))
    // names for the fault list; it still shows without them
    listMembers().then((ms) => setMemberNames(Object.fromEntries(ms.map((m) => [m.id, m.full_name])))).catch(() => {})
  }, [])
  const equipmentNames = useMemo(() => Object.fromEntries((items ?? []).map((i) => [i.id, i.name])), [items])

  const shown = useMemo(() => (items ?? []).filter((i) =>
    (filter === 'all' || (filter === 'general' ? i.unit === null : i.unit === filter))
    && i.name.toLowerCase().includes(query.trim().toLowerCase())), [items, filter, query])

  const sums = shown.reduce((s, i) => ({
    total: s.total + total(i), working: s.working + i.working, needs_repair: s.needs_repair + i.needs_repair, damaged: s.damaged + i.damaged,
  }), { total: 0, working: 0, needs_repair: 0, damaged: 0 })

  const filters: Array<[Filter, string]> = [['all', 'All'], ...UNITS.map((u) => [u, UNIT_LABELS[u]] as [Filter, string]), ['general', 'General']]

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3 px-1">
        <h1 className="text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Equipment</h1>
        <div className="flex gap-2">
          <Link to="/equipment/fault" className="btn btn-ghost btn-sm" aria-label="Report a fault">
            <TriangleAlert aria-hidden="true" size={15} /> Fault
          </Link>
          {canEdit && (
            <Link to="/equipment/new" className="btn btn-primary btn-sm" aria-label="Add equipment">
              <Plus aria-hidden="true" size={16} strokeWidth={2.75} /> Add
            </Link>
          )}
        </div>
      </div>

      {flash && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-ok/10 px-4 py-3 text-sm font-medium text-ok">
          <CheckCircle2 aria-hidden="true" size={16} /> {flash}
        </p>
      )}
      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}

      <FaultsList canFix={canEdit} equipmentNames={equipmentNames} memberNames={memberNames} />

      <Coupon as="section" aria-label="Totals">
        <CouponHead><Boxes aria-hidden="true" size={14} strokeWidth={2.5} /> {filter === 'all' ? 'All equipment' : filters.find(([f]) => f === filter)?.[1]}</CouponHead>
        <div className="grid grid-cols-4 gap-3 px-5 py-4">
          <CouponField label="Total"><span className="carbon text-[1.15rem]">{sums.total}</span></CouponField>
          <CouponField label="Working"><span className="carbon text-[1.15rem] !text-ok">{sums.working}</span></CouponField>
          <CouponField label="Repair"><span className="carbon text-[1.15rem]">{sums.needs_repair}</span></CouponField>
          <CouponField label="Damaged"><span className="carbon text-[1.15rem] !text-void">{sums.damaged}</span></CouponField>
        </div>
      </Coupon>

      <div className="flex flex-col gap-3">
        <label className="relative block">
          <span className="sr-only">Search equipment</span>
          <Search aria-hidden="true" size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" />
          <input className="field-input !pl-10" type="search" placeholder="Search equipment" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by unit">
          {filters.map(([f, label]) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
              className={`caps min-h-11 shrink-0 rounded-full px-4 text-[0.78rem] ${filter === f ? 'bg-navy text-yellow' : 'bg-coupon text-ink'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {items === null && !error && <p className="px-1 text-sm text-ink-2">Loading the equipment log…</p>}
      {items !== null && shown.length === 0 && (
        <p className="px-1 text-[0.95rem] text-ink-2">
          {items.length === 0 ? (canEdit ? 'Nothing logged yet. Add the first item.' : 'Nothing logged yet.') : 'No equipment matches.'}
        </p>
      )}

      <ul className="flex flex-col gap-3">
        {shown.map((i) => (
          <li key={i.id}>
            <Link to={`/equipment/${i.id}`} className="coupon flex flex-col gap-2 px-4 py-3">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-bold leading-snug [font-stretch:90%]">{i.name}</span>
                  <span className="caps text-[0.75rem] text-ink-2">{i.unit ? UNIT_LABELS[i.unit] : 'General'}</span>
                </span>
                <span className="carbon shrink-0 text-[1.4rem] leading-none">{total(i)}</span>
              </span>
              <CountBar item={i} />
              <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-[0.85rem]">
                <span className="text-ok">{i.working} working</span>
                {i.needs_repair > 0 && <span className="font-semibold text-ink">{i.needs_repair} need repair</span>}
                {i.damaged > 0 && <span className="font-semibold text-void">{i.damaged} damaged</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
