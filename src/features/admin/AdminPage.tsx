import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { formatPhone } from '../../lib/phone'
import { LEVELS, UNITS, UNIT_LABELS, type Level, type Member, type Unit } from '../../lib/types'
import { listMembers, updateMember, type MemberPatch } from './api'

const smallBtn = 'rounded-lg border border-line px-3 py-1.5 text-sm disabled:opacity-50'
const selectCls = 'rounded-lg border border-line bg-ink px-2 py-1.5 text-sm'

export default function AdminPage() {
  const { member: me } = useAuth()
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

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
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  if (!members) {
    return error ? <p role="alert" className="text-live">{error}</p> : <p className="text-muted">Loading members…</p>
  }

  const pending = members.filter((x) => x.status === 'pending')
  const others = members.filter((x) => x.status !== 'pending')

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">Admin</h1>
      {error && <p role="alert" className="rounded-lg border border-live/40 bg-live/10 p-3 text-sm text-live">{error}</p>}

      <section aria-label="Pending sign-ups" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Pending sign-ups ({pending.length})</h2>
        {pending.length === 0 && <p className="text-sm text-muted">No one is waiting for approval.</p>}
        {pending.map((p) => (
          <article key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-panel p-4">
            <div>
              <p className="font-medium">{p.full_name}</p>
              <p className="text-sm text-muted">{UNIT_LABELS[p.unit]} · {p.level}L · {formatPhone(p.phone)}</p>
            </div>
            <div className="flex gap-2">
              <button aria-label={`Approve ${p.full_name}`} className={`${smallBtn} border-accent text-accent`}
                disabled={busyId === p.id} onClick={() => void change(p, { status: 'approved' })}>Approve</button>
              <button aria-label={`Reject ${p.full_name}`} className={smallBtn}
                disabled={busyId === p.id}
                onClick={() => void change(p, { status: 'deactivated' }, `Reject ${p.full_name}?`)}>Reject</button>
            </div>
          </article>
        ))}
      </section>

      <section aria-label="Members" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Members ({others.length})</h2>
        {others.map((x) => {
          const isMe = x.id === me?.id
          const busy = busyId === x.id
          return (
            <article key={x.id} className={`flex flex-col gap-3 rounded-xl border border-line bg-panel p-4 ${x.status === 'deactivated' ? 'opacity-60' : ''}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">{x.full_name}{isMe && <span className="ml-2 text-xs text-accent">You</span>}</p>
                  <p className="text-sm text-muted">
                    {formatPhone(x.phone)} · {x.role === 'executive' ? 'Executive' : 'Organizer'}
                    {x.status === 'deactivated' && ' · Deactivated'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label={`Unit for ${x.full_name}`} className={selectCls} value={x.unit} disabled={busy}
                  onChange={(e) => void change(x, { unit: e.target.value as Unit })}>
                  {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
                </select>
                <select aria-label={`Level for ${x.full_name}`} className={selectCls} value={x.level} disabled={busy}
                  onChange={(e) => void change(x, { level: Number(e.target.value) as Level })}>
                  {LEVELS.map((l) => <option key={l} value={l}>{l}L</option>)}
                </select>
                {!isMe && x.status === 'approved' && (
                  x.role === 'executive' ? (
                    <button aria-label={`Make organizer ${x.full_name}`} className={smallBtn} disabled={busy}
                      onClick={() => void change(x, { role: 'organizer' }, `Remove executive access from ${x.full_name}?`)}>Make organizer</button>
                  ) : (
                    <button aria-label={`Make executive ${x.full_name}`} className={smallBtn} disabled={busy}
                      onClick={() => void change(x, { role: 'executive' }, `Give ${x.full_name} executive access?`)}>Make executive</button>
                  )
                )}
                {!isMe && (
                  x.status === 'approved' ? (
                    <button aria-label={`Deactivate ${x.full_name}`} className={`${smallBtn} text-live`} disabled={busy}
                      onClick={() => void change(x, { status: 'deactivated' }, `Deactivate ${x.full_name}? They will lose access.`)}>Deactivate</button>
                  ) : (
                    <button aria-label={`Reactivate ${x.full_name}`} className={smallBtn} disabled={busy}
                      onClick={() => void change(x, { status: 'approved' })}>Reactivate</button>
                  )
                )}
              </div>
            </article>
          )
        })}
      </section>
    </div>
  )
}
