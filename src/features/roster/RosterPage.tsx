import { CalendarDays } from 'lucide-react'
import NotYetIssued from '../../ui/NotYetIssued'

export default function RosterPage() {
  return (
    <NotYetIssued title="Roster" icon={CalendarDays} stage={3}
      items={['Your duties for the semester', 'Sunday, Monday and Wednesday services', 'Mark yourself unavailable', 'Reminders before every duty']} />
  )
}
