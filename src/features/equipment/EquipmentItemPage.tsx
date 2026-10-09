import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, History, Minus, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { isAdmin, UNIT_LABELS, UNITS, type Unit } from '../../lib/types'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import Field from '../../ui/Field'
import { lagosTime, ticketDate } from '../../ui/format'
import { listMembers } from '../admin/api'
import {
  addEquipment, deleteEquipment, fetchItem, total, updateEquipment, validateEquipment,
  type Equipment, type EquipmentChange, type EquipmentInput,
} from './api'
import { CountBar } from './EquipmentPage'

type Count = 'working' | 'needs_repair' | 'damaged'
const COUNTS: Array<{ key: Count; label: string; more: string; less: string; tone: string }> = [
  { key: 'working', label: 'Working', more: 'Add one more working', less: 'Remove one working', tone: 'text-ok' },
  { key: 'needs_repair', label: 'Needs repair', more: 'Add one more needing repair', less: 'Remove one needing repair', tone: 'text-ink' },
  { key: 'damaged', label: 'Damaged / spoiled', more: 'Add one more damaged', less: 'Remove one damaged', tone: 'text-void' },
]

const BLANK: EquipmentInput = { name: '', unit: null, working: 0, needs_repair: 0, damaged: 0, notes: null }

function summary(c: Pick<EquipmentChange, 'working' | 'needs_repair' | 'damaged'>) {
  return `${c.working} working · ${c.needs_repair} need repair · ${c.damaged} damaged`
}

/** Add an item (/equipment/new) or open one (/equipment/:id): admins edit, everyone sees the counts and history. */
export default function EquipmentItemPage() {
  const { id } = useParams()
  const isNew = !id
  const { member } = useAuth()
  const canEdit = isAdmin(member?.role)
  const navigate = useNavigate()
  const [item, setItem] = useState<Equipment | null>(null)
  const [form, setForm] = useState<EquipmentInput>(BLANK)
  const [changes, setChanges] = useState<EquipmentChange[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<ReturnType<typeof validateEquipment>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!id) return
    fetchItem(id)
      .then(({ item: i, changes: c }) => {
        setItem(i)
        setChanges(c)
        setForm({ name: i.name, unit: i.unit, working: i.working, needs_repair: i.needs_repair, damaged: i.damaged, notes: null })
      })
      .catch((e: Error) => setError(e.message))
    listMembers().then((ms) => setNames(Object.fromEntries(ms.map((m) => [m.id, m.full_name])))).catch(() => undefined)
  }, [id])

  const setCount = (key: Count, value: number) => setForm((f) => ({ ...f, [key]: Math.max(0, Math.floor(value || 0)) }))

  async function save(e: FormEvent) {
    e.preventDefault()
    const input = { ...form, name: form.name.trim(), notes: form.notes?.trim() || null }
    const problems = validateEquipment(input)
    setErrors(problems)
    if (Object.keys(problems).length) return
    setBusy(true)
    setError(null)
    try {
      if (isNew) {
        await addEquipment(input, member!.id)
        navigate('/equipment', { state: { flash: `${input.name} added.` } })
      } else {
        await updateEquipment(id, input)
        navigate('/equipment', { state: { flash: `${input.name} updated.` } })
      }
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  async function remove() {
    if (!item || !window.confirm(`Remove ${item.name} from the equipment log? Its history goes too.`)) return
    try {
      await deleteEquipment(item.id)
      navigate('/equipment', { state: { flash: `${item.name} removed.` } })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  if (isNew && !canEdit) return null

  return (
    <div className="flex flex-col gap-5">
      <Link to="/equipment" className="caps flex min-h-11 items-center gap-1.5 self-start px-1 text-[0.75rem] text-ink-2">
        <ArrowLeft aria-hidden="true" size={15} /> Equipment
      </Link>
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">
        {isNew ? 'Add equipment' : (item?.name ?? '…')}
      </h1>

      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}

      {canEdit ? (
        <Coupon as="section" aria-label="Details">
          <form onSubmit={save} noValidate>
            <div className="flex flex-col gap-4 px-5 pb-5 pt-4">
              <Field label="Name" error={errors.name}>
                <input className="field-input" maxLength={80} placeholder="e.g. Wireless mic" value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </Field>
              <Field label="Unit">
                <select className="field-input" value={form.unit ?? ''} onChange={(e) => setForm((f) => ({ ...f, unit: (e.target.value || null) as Unit | null }))}>
                  <option value="">General (shared)</option>
                  {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
                </select>
              </Field>
            </div>
            <Perforation />
            <div className="flex flex-col gap-3 px-5 py-4">
              {COUNTS.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-3">
                  <label htmlFor={`count-${c.key}`} className={`font-semibold ${c.tone}`}>{c.label}</label>
                  <div className="flex items-center gap-1.5">
                    <button type="button" aria-label={c.less} className="grid size-11 place-items-center rounded-md bg-stock text-navy disabled:opacity-40"
                      disabled={form[c.key] === 0} onClick={() => setCount(c.key, form[c.key] - 1)}>
                      <Minus aria-hidden="true" size={17} />
                    </button>
                    <input id={`count-${c.key}`} className="field-input tnum !w-16 text-center" inputMode="numeric"
                      value={String(form[c.key])} onChange={(e) => setCount(c.key, Number(e.target.value.replace(/\D/g, '')))} />
                    <button type="button" aria-label={c.more} className="grid size-11 place-items-center rounded-md bg-stock text-navy"
                      onClick={() => setCount(c.key, form[c.key] + 1)}>
                      <Plus aria-hidden="true" size={17} />
                    </button>
                  </div>
                </div>
              ))}
              <p className="flex items-baseline justify-between border-t border-dashed border-rule pt-3">
                <span className="caps text-[0.75rem] text-ink-2">Total</span>
                <span className="carbon text-[1.3rem]">{total(form)}</span>
              </p>
              {errors.counts && <p role="alert" className="text-sm font-medium text-void">{errors.counts}</p>}
            </div>
            <Perforation />
            <div className="flex flex-col gap-3 px-5 py-4">
              <Field label="Note" hint="Optional. What changed, e.g. 'one cable cut at the joint'.">
                <textarea className="field-input min-h-20" maxLength={500} value={form.notes ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
              </Field>
              <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
              {!isNew && item && (
                <button type="button" className="btn btn-ghost btn-sm !text-void" onClick={() => void remove()}>
                  <Trash2 aria-hidden="true" size={15} /> Remove from the log
                </button>
              )}
            </div>
          </form>
        </Coupon>
      ) : item && (
        <Coupon as="section" aria-label="Details">
          <CouponHead>{item.unit ? UNIT_LABELS[item.unit] : 'General'}</CouponHead>
          <div className="flex flex-col gap-3 px-5 py-4">
            <p className="flex items-baseline justify-between">
              <span className="caps text-[0.75rem] text-ink-2">Total</span>
              <span className="carbon text-[1.6rem] leading-none">{total(item)}</span>
            </p>
            <CountBar item={item} />
            {COUNTS.map((c) => (
              <p key={c.key} className="flex items-baseline justify-between">
                <span className={`font-semibold ${c.tone}`}>{c.label}</span>
                <span className="carbon">{item[c.key]}</span>
              </p>
            ))}
          </div>
        </Coupon>
      )}

      {!isNew && changes.length > 0 && (
        <Coupon as="section" aria-label="History">
          <CouponHead><History aria-hidden="true" size={14} strokeWidth={2.5} /> History</CouponHead>
          <ul className="divide-y divide-dashed divide-rule">
            {changes.map((c) => (
              <li key={c.id} className="px-5 py-3">
                <p className="text-[0.95rem] font-semibold">
                  {c.kind === 'added' ? 'Added' : 'Updated'} by {(c.changed_by && names[c.changed_by]) || 'an admin'}
                </p>
                <p className="text-sm text-ink-2">{summary(c)}</p>
                {c.note && <p className="mt-0.5 text-sm text-ink">{c.note}</p>}
                <p className="carbon mt-1 text-[0.78rem]">{ticketDate(new Date(c.changed_at))} · {lagosTime(c.changed_at)}</p>
              </li>
            ))}
          </ul>
        </Coupon>
      )}
    </div>
  )
}
