import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'

const TABS = [
  { to: '/', label: 'Home', end: true },
  { to: '/obs', label: 'OBS' },
  { to: '/power', label: 'Power' },
  { to: '/roster', label: 'Roster' },
]

export default function AppShell() {
  const { member, signOut } = useAuth()
  const tabs = member?.role === 'executive' ? [...TABS, { to: '/admin', label: 'Admin' }] : TABS
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="flex items-center justify-between border-b border-line px-5 py-3">
        <span className="text-sm font-semibold uppercase tracking-widest text-accent">RCF Media</span>
        <button className="text-sm text-muted" onClick={() => void signOut()}>Sign out</button>
      </header>
      <main className="flex-1 p-5 pb-28">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto flex max-w-xl">
          {tabs.map((t) => (
            <li key={t.to} className="flex-1">
              <NavLink
                to={t.to}
                end={'end' in t ? t.end : false}
                className={({ isActive }) =>
                  `block py-4 text-center text-sm font-medium ${isActive ? 'text-accent' : 'text-muted'}`
                }
              >
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
