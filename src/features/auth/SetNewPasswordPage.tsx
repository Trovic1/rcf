import { useAuth } from '../../lib/auth/AuthProvider'
import AuthLayout from './AuthLayout'
import ChangePasswordForm from './ChangePasswordForm'

/** After an admin reset: the member signed in with a temporary password and must choose their own first. */
export default function SetNewPasswordPage() {
  const { signOut } = useAuth()
  return (
    <AuthLayout
      coupon="Member pass"
      title="Choose a new password"
      intro="You signed in with a temporary password from an admin. Choose your own to continue."
      footer={<button className="py-2 font-semibold text-carbon underline" onClick={() => void signOut()}>Sign out</button>}
    >
      {/* the app moves on by itself once the password is saved (the sign-in updates) */}
      <ChangePasswordForm onDone={() => {}} submitLabel="Save and continue" />
    </AuthLayout>
  )
}
