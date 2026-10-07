import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import AdminPage from '../admin/AdminPage'
import HomePage from '../home/HomePage'
import ObsPage from '../obs/ObsPage'
import FuelForm from '../power/FuelForm'
import MaintenanceForm from '../power/MaintenanceForm'
import PowerPage from '../power/PowerPage'
import PowerSummaryPage from '../power/PowerSummaryPage'
import RosterPage from '../roster/RosterPage'
import AppShell from './AppShell'

function RequireAdmin({ children }: { children: ReactNode }) {
  const { member } = useAuth()
  return member?.role === 'admin' ? children : <Navigate to="/" replace />
}

export default function ShellRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="obs" element={<ObsPage />} />
        <Route path="power" element={<PowerPage />} />
        <Route path="power/fuel" element={<FuelForm />} />
        <Route path="power/maintenance" element={<MaintenanceForm />} />
        <Route path="power/summary" element={<PowerSummaryPage />} />
        <Route path="roster" element={<RosterPage />} />
        <Route path="admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
