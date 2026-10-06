import { useAuth } from '../../lib/auth/AuthProvider'

export default function HomePage() {
  const { member } = useAuth()
  const firstName = member?.full_name.split(' ')[0] ?? ''
  return (
    <section className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">Welcome, {firstName}</h1>
      <p className="text-muted">Today's duties, generator status and announcements will appear here.</p>
    </section>
  )
}
