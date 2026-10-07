import { Video } from 'lucide-react'
import NotYetIssued from '../../ui/NotYetIssued'

export default function ObsPage() {
  return (
    <NotYetIssued title="OBS" icon={Video} stage={5}
      items={['Connect to the church OBS laptop', 'Switch scenes with one tap', 'Go live and record, with hold-to-confirm', 'Mute sources and watch levels']} />
  )
}
