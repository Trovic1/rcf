import { useCallback, useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { formatPhone } from '../../lib/phone'
import { FIXED_UNIT_LEVEL, LEVELS, ROLES, ROLE_LABELS, UNITS, UNIT_LABELS, type Level, type Member, type MemberRole, type Unit } from '../../lib/types'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import Stamp from '../../ui/Stamp'
import UnitRibbon from '../../ui/UnitRibbon'
import { listMembers, updateMember, type MemberPatch } from './api'

const selectCls = 'field-input !min-h-10 !w-auto !py-0 !text-sm'

export default function AdminPage() {
  const { member: me } = useAuth()
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  // members validated in this session get the stamp-down moment on their pass
  const [justApproved, setJustApproved] = useState<Set<string>>(new Set())

  const load = useCallback(async () => {
    try {
      setMembers(await listMembers())
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function change(target: Member, patch: MemberPatch, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusyId(target.id)
    try {
      const updated = await updateMember(target.id, patch)
      setMembers((list) => list?.map((x) => (x.id === updated.id ? updated : x)) ?? null)
      if (target.status === 'pending' && updated.status === 'approved') {
        setJustApproved((s) => new Set(s).add(updated.id))
      }
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  function changeLevel(x: Member, level: Level) {
    // the database requires a unit for 400L and none for other levels
    const unit = level === FIXED_UNIT_LEVEL ? (x.unit ?? 'sound') : null
    void change(x, { level, unit })
  }

  function changeRole(x: Member, role: MemberRole) {
    // organizer, executive and admin all take "an"
    void change(x, { role }, `Make ${x.full_name} an ${ROLE_LABELS[role].toLowerCase()}?`)
  }

  if (!members) {
    return error ? <p role="alert" className="text-void">{error}</p> : <p className="caps text-sm text-ink-2">Loading members…</p>
  }

  const pending = members.filter((x) => x.status === 'pending')
  const others = members.filter((x) => x.status !== 'pending')

  return (
    <div className="flex flex-col gap-7">
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Admin</h1>
      {error && (
        <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>
      )}

      <section aria-label="Pending sign-ups" className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 px-1 text-lg font-bold [font-stretch:90%]">
          Pending sign-ups
          <span className={`carbon rounded px-1.5 py-0.5 text-[0.75rem] ${pending.length ? 'bg-yellow !text-navy' : 'bg-carbon-wash'}`}>
            {pending.length}
          </span>
        </h2>
        {pending.length === 0 && (
          <p className="px-1 text-[0.95rem] text-ink-2">No one is waiting for approval.</p>
        )}
        {pending.map((p) => (
          <Coupon key={p.id}>
            <CouponHead right={<span className="carbon text-[0.72rem] text-on-navy-2">{formatPhone(p.phone)}</span>}>New member</CouponHead>
            <div className="flex items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="truncate text-[1.1rem] font-bold">{p.full_name}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <UnitRibbon unit={p.unit} level={p.level} />
                  <span className="carbon text-[0.8rem]">{p.level}L</span>
                </div>
              </div>
            </div>
            <Perforation />
            <div className="flex gap-2 px-5 py-3">
              <button aria-label={`Approve ${p.full_name}`} className="btn btn-primary btn-sm flex-1"
                disabled={busyId === p.id} onClick={() => void change(p, { status: 'approved' })}>
                <Check aria-hidden="true" size={16} strokeWidth={3} /> Approve
              </button>
              <button aria-label={`Reject ${p.full_name}`} className="btn btn-ghost btn-sm"
                disabled={busyId === p.id}
                onClick={() => void change(p, { status: 'deactivated' }, `Reject ${p.full_name}?`)}>
                <X aria-hidden="true" size={16} strokeWidth={3} /> Reject
              </button>
            </div>
          </Coupon>
        ))}
      </section>

      <section aria-label="Members" className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 px-1 text-lg font-bold [font-stretch:90%]">
          Members <span className="carbon rounded bg-carbon-wash px-1.5 py-0.5 text-[0.75rem]">{others.length}</span>
        </h2>
        {others.map((x) => {
          const isMe = x.id === me?.id
          const busy = busyId === x.id
          const deactivated = x.status === 'deactivated'
          return (
            <Coupon key={x.id} className="overflow-hidden">
              <div className="relative flex items-start justify-between gap-3 px-5 pb-3 pt-4">
                <div className={`min-w-0 ${deactivated ? 'opacity-55' : ''}`}>
                  <p className="truncate text-[1.05rem] font-bold">
                    {x.full_name}
                    {isMe && <span className="tabcap caps ml-2 bg-yellow align-middle text-navy">You</span>}
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-sm text-ink-2">
                    <span className="carbon text-[0.8rem]">{formatPhone(x.phone)}</span>
                    <span aria-hidden="true">·</span>
                    {ROLE_LABELS[x.role]}
                  </p>
                </div>
                {deactivated && <Stamp label="Void" tone="void" className="text-sm" />}
                {!deactivated && justApproved.has(x.id) && <Stamp label="Approved" tone="ok" press className="text-sm" />}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-rule px-5 py-3">
                {x.level === FIXED_UNIT_LEVEL ? (
                  <select aria-label={`Unit for ${x.full_name}`} className={selectCls} value={x.unit ?? 'sound'} disabled={busy}
                    onChange={(e) => void change(x, { unit: e.target.value as Unit })}>
                    {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
                  </select>
                ) : (
                  <UnitRibbon unit={null} level={x.level} />
                )}
                <select aria-label={`Level for ${x.full_name}`} className={`${selectCls} tnum`} value={x.level} disabled={busy}
                  onChange={(e) => changeLevel(x, Number(e.target.value) as Level)}>
                  {LEVELS.map((l) => <option key={l} value={l}>{l}L</option>)}
                </select>
                {!isMe && x.status === 'approved' && (
                  <select aria-label={`Role for ${x.full_name}`} className={selectCls} value={x.role} disabled={busy}
                    onChange={(e) => changeRole(x, e.target.value as MemberRole)}>
                    {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                  </select>
                )}
                <span className="flex-1" />
                {!isMe && (
                  x.status === 'approved' ? (
                    <button aria-label={`Deactivate ${x.full_name}`} className="btn btn-sm text-void [box-shadow:inset_0_0_0_2px_var(--color-void)]" disabled={busy}
                      onClick={() => void change(x, { status: 'deactivated' }, `Deactivate ${x.full_name}? They will lose access.`)}>Deactivate</button>
                  ) : (
                    <button aria-label={`Reactivate ${x.full_name}`} className="btn btn-navy btn-sm" disabled={busy}
                      onClick={() => void change(x, { status: 'approved' })}>Reactivate</button>
                  )
                )}
              </div>
            </Coupon>
          )
        })}
      </section>
    </div>
  )
}
