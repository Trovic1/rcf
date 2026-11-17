import { Route, Routes } from 'react-router'
import FullScreenMessage from './components/FullScreenMessage'
import SignInPage from './features/auth/SignInPage'
import SignUpPage from './features/auth/SignUpPage'
import SetNewPasswordPage from './features/auth/SetNewPasswordPage'
import BiodataPage from './features/home/BiodataPage'
import { biodataComplete } from './lib/biodata'
import StatusScreen from './features/auth/StatusScreen'
import ShellRoutes from './features/shell/ShellRoutes'
import { useAuth } from './lib/auth/AuthProvider'
import { gateFor } from './lib/auth/gate'

export default function App() {
  const { session, member, loading, error } = useAuth()
  const gate = gateFor({ loading, hasSession: Boolean(session), error, member })

  if (gate === 'loading') return <FullScreenMessage title="Loading…" />
  // an admin reset their password: they choose their own before anything else
  if (gate === 'approved' && session?.user?.user_metadata?.must_change_password === true) return <SetNewPasswordPage />
  // members who joined before bio-data fill it in once
  if (gate === 'approved' && !biodataComplete(member)) return <BiodataPage />
  if (gate === 'approved') return <ShellRoutes />
  if (gate === 'signed-out') {
    return (
      <Routes>
        <Route path="/sign-up" element={<SignUpPage />} />
        <Route path="*" element={<SignInPage />} />
      </Routes>
    )
  }
  return <StatusScreen gate={gate} />
}
