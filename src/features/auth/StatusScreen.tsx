import FullScreenMessage from '../../components/FullScreenMessage'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Gate } from '../../lib/auth/gate'

const COPY: Partial<Record<Gate, { title: string; body: string }>> = {
  pending: { title: 'Waiting for approval', body: 'Your profile has been created. An executive needs to approve it before you can use the app.' },
  deactivated: { title: 'Account deactivated', body: 'Your account has been deactivated. Speak to a media executive if you think this is a mistake.' },
  'no-profile': { title: 'Profile not found', body: 'We could not find your media team profile. Speak to a media executive.' },
  error: { title: 'Could not connect', body: 'Check your internet connection and try again.' },
}

export default function StatusScreen({ gate }: { gate: Gate }) {
  const { refreshMember, signOut } = useAuth()
  const copy = COPY[gate] ?? COPY['no-profile']!
  return (
    <FullScreenMessage title={copy.title} body={copy.body}>
      <div className="flex gap-3">
        <button className="rounded-xl bg-accent px-4 py-2 font-semibold text-ink" onClick={() => void refreshMember()}>
          {gate === 'error' ? 'Try again' : 'Check again'}
        </button>
        <button className="rounded-xl border border-line px-4 py-2" onClick={() => void signOut()}>Sign out</button>
      </div>
    </FullScreenMessage>
  )
}
