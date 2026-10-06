import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import AdminPage from '../admin/AdminPage'
import HomePage from '../home/HomePage'
import ObsPage from '../obs/ObsPage'
import PowerPage from '../power/PowerPage'
import RosterPage from '../roster/RosterPage'
import AppShell from './AppShell'

function RequireExecutive({ children }: { children: ReactNode }) {
  const { member } = useAuth()
  return member?.role === 'executive' ? children : <Navigate to="/" replace />
}

export default function ShellRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="obs" element={<ObsPage />} />
        <Route path="power" element={<PowerPage />} />
        <Route path="roster" element={<RosterPage />} />
        <Route path="admin" element={<RequireExecutive><AdminPage /></RequireExecutive>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
