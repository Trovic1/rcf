import { Route, Routes } from 'react-router'
import FullScreenMessage from './components/FullScreenMessage'
import SignInPage from './features/auth/SignInPage'
import SignUpPage from './features/auth/SignUpPage'
import StatusScreen from './features/auth/StatusScreen'
import ShellRoutes from './features/shell/ShellRoutes'
import { useAuth } from './lib/auth/AuthProvider'
import { gateFor } from './lib/auth/gate'

export default function App() {
  const { session, member, loading, error } = useAuth()
  const gate = gateFor({ loading, hasSession: Boolean(session), error, member })

  if (gate === 'loading') return <FullScreenMessage title="Loading…" />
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
