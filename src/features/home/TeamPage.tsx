import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Search } from 'lucide-react'
import { dobLabel, locationLabel } from '../../lib/biodata'
import { formatPhone } from '../../lib/phone'
import { placementLabel, type Member } from '../../lib/types'
import { fetchDirectory } from './biodataApi'

/** Everyone on the team with their bio-data (visible to all approved members). */
export default function TeamPage() {
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  useEffect(() => {
    fetchDirectory().then(setMembers).catch((e: Error) => setError(e.message))
  }, [])
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (members ?? []).filter((m) => !q || [m.full_name, m.department, m.lodge].some((f) => f?.toLowerCase().includes(q)))
  }, [members, query])

  return (
    <div className="flex flex-col gap-5">
      <Link to="/" className="caps flex min-h-11 items-center gap-1.5 self-start px-1 text-[0.75rem] text-ink-2">
        <ArrowLeft aria-hidden="true" size={15} /> Home
      </Link>
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Team directory</h1>
      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}
      <label className="relative block">
        <span className="sr-only">Search the team</span>
        <Search aria-hidden="true" size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" />
        <input className="field-input !pl-10" type="search" placeholder="Name, department or lodge" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {members === null && !error && <p className="px-1 text-sm text-ink-2">Loading…</p>}
      <ul className="flex flex-col gap-3">
        {shown.map((m) => (
          <li key={m.id} className="coupon flex flex-col gap-1 px-4 py-3">
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-bold leading-snug [font-stretch:90%]">{m.full_name}</span>
              <span className="carbon shrink-0 text-[0.8rem]">{m.level}L</span>
            </p>
            <p className="text-[0.88rem] text-ink-2">{placementLabel(m)}{m.department ? ` · ${m.department}` : ''}</p>
            {(m.lodge || m.gate) && <p className="text-[0.88rem]">{locationLabel(m)}</p>}
            <p className="text-[0.85rem] text-ink-2">
              <span className="carbon">{formatPhone(m.phone)}</span>
              {m.dob && <> · Born {dobLabel(m.dob)}</>}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
