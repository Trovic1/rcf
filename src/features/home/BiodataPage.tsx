import { useAuth } from '../../lib/auth/AuthProvider'
import AuthLayout from '../auth/AuthLayout'
import BiodataForm from './BiodataForm'

/** Once, for members who joined before bio-data: fill it in, then the app opens as usual. */
export default function BiodataPage() {
  const { member, signOut } = useAuth()
  return (
    <AuthLayout
      coupon="Member pass"
      title="Complete your bio-data"
      intro={`Hi ${member?.full_name.split(' ')[0] ?? ''}, OC-HUB now keeps a short bio-data for every member. It takes a minute.`}
      footer={<button className="py-2 font-semibold text-carbon underline" onClick={() => void signOut()}>Sign out</button>}
    >
      {/* once saved, the member row is complete and the app opens by itself */}
      <BiodataForm submitLabel="Save and continue" />
    </AuthLayout>
  )
}
