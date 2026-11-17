import { useState } from 'react'
import { Link } from 'react-router'
import { Pencil, Users } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { dobLabel, locationLabel } from '../../lib/biodata'
import { CouponField } from '../../ui/Coupon'
import BiodataForm from './BiodataForm'

/** Bio-data on the Member pass: shown, edited, and a link to the team directory. */
export default function MyBiodata() {
  const { member } = useAuth()
  const [editing, setEditing] = useState(false)
  if (!member) return null
  if (editing) {
    return (
      <div className="flex flex-col gap-3 px-5 pb-4 pt-3">
        <span className="caps text-[0.75rem] text-ink-2">Bio-data</span>
        <BiodataForm onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3 px-5 pb-4 pt-3">
      <div className="flex items-center justify-between gap-3">
        <span className="caps text-[0.75rem] text-ink-2">Bio-data</span>
        <button className="caps flex min-h-11 items-center gap-1.5 text-[0.75rem] text-carbon underline" onClick={() => setEditing(true)}
          aria-label="Edit your bio-data">
          <Pencil aria-hidden="true" size={13} /> Edit
        </button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <CouponField label="Department" className="col-span-2">{member.department ?? '—'}</CouponField>
        <CouponField label="Date of birth">{member.dob ? <span className="carbon text-[0.9rem]">{dobLabel(member.dob)}</span> : '—'}</CouponField>
        <CouponField label="Location">{locationLabel(member) || '—'}</CouponField>
      </div>
      <Link to="/team" className="btn btn-ghost btn-sm self-start">
        <Users aria-hidden="true" size={15} /> Team directory
      </Link>
    </div>
  )
}
