import { Zap } from 'lucide-react'
import NotYetIssued from '../../ui/NotYetIssued'

export default function PowerPage() {
  return (
    <NotYetIssued title="Power" icon={Zap} stage={2}
      items={['Start and stop the generator log', 'Record fuel purchases with receipts', 'Track maintenance and service due', 'Monthly fuel and cost summary']} />
  )
}
