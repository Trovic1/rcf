import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import AdminPage from '../admin/AdminPage'
import AnnouncementsPage from '../announcements/AnnouncementsPage'
import ComposeAnnouncement from '../announcements/ComposeAnnouncement'
import HomePage from '../home/HomePage'
import TeamPage from '../home/TeamPage'
import ObsPage from '../obs/ObsPage'
import FuelForm from '../power/FuelForm'
import MaintenanceForm from '../power/MaintenanceForm'
import PowerPage from '../power/PowerPage'
import PowerSummaryPage from '../power/PowerSummaryPage'
import AttendancePage from '../roster/AttendancePage'
import AttendanceRecordPage from '../roster/AttendanceRecordPage'
import RemindersPage from '../roster/RemindersPage'
import RosterPage from '../roster/RosterPage'
import { isAdmin } from '../../lib/types'
import EquipmentItemPage from '../equipment/EquipmentItemPage'
import EquipmentPage from '../equipment/EquipmentPage'
import FaultReportPage from '../equipment/FaultReportPage'
import AppShell from './AppShell'

function RequireAdmin({ children }: { children: ReactNode }) {
  const { member } = useAuth()
  return isAdmin(member?.role) ? children : <Navigate to="/" replace />
}

export default function ShellRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="team" element={<TeamPage />} />
        <Route path="obs" element={<ObsPage />} />
        <Route path="power" element={<PowerPage />} />
        <Route path="power/fuel" element={<FuelForm />} />
        <Route path="power/maintenance" element={<MaintenanceForm />} />
        <Route path="power/summary" element={<PowerSummaryPage />} />
        <Route path="roster" element={<RosterPage />} />
        <Route path="roster/attendance" element={<AttendanceRecordPage />} />
        <Route path="roster/reminders" element={<RemindersPage />} />
        <Route path="roster/attendance/:eventId" element={<AttendancePage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="announcements/new" element={<ComposeAnnouncement />} />
        <Route path="equipment" element={<EquipmentPage />} />
        <Route path="equipment/new" element={<EquipmentItemPage />} />
        <Route path="equipment/fault" element={<FaultReportPage />} />
        <Route path="equipment/:id" element={<EquipmentItemPage />} />
        <Route path="admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
