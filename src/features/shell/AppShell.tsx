import { useEffect } from 'react'
import { NavLink, Outlet } from 'react-router'
import { Boxes, CalendarDays, House, LogOut, ShieldCheck, Video, WifiOff, Zap, type LucideIcon } from 'lucide-react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { registerPush } from '../../lib/push'
import { syncPending } from '../power/sync'
import PushBanner from '../../ui/PushBanner'
import UpdateBanner from '../../ui/UpdateBanner'
import WebPushPrompt from '../../ui/WebPushPrompt'
import { syncWebPush } from '../../lib/webPush'
import { useOnline } from '../../lib/useOnline'
import { isAdmin } from '../../lib/types'
import Wordmark from '../../ui/Wordmark'

interface Tab { to: string; label: string; icon: LucideIcon; end?: boolean }

const TABS: Tab[] = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/obs', label: 'OBS', icon: Video },
  { to: '/power', label: 'Power', icon: Zap },
  { to: '/roster', label: 'Roster', icon: CalendarDays },
  { to: '/equipment', label: 'Equipment', icon: Boxes },
]
const ADMIN_TAB: Tab = { to: '/admin', label: 'Admin', icon: ShieldCheck }

export default function AppShell() {
  const { member, signOut } = useAuth()
  const memberId = member?.id
  useEffect(() => {
    // the shell only renders for approved members, so this phone can be linked to them; checked again on
    // return to the app in case notifications were switched on in Android Settings
    if (!memberId) return
    void registerPush(memberId)
    // the website: keep this browser's reminders linked to whoever is signed in
    void syncWebPush().catch(() => {})
    const onVisible = () => document.visibilityState === 'visible' && void registerPush(memberId)
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [memberId])
  useEffect(() => {
    // power entries logged offline go out as soon as the app is open and online, whichever tab is showing
    if (!memberId) return
    const sync = () => void syncPending(memberId)
    const onVisible = () => document.visibilityState === 'visible' && sync()
    sync()
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [memberId])
  const online = useOnline()
  const tabs = isAdmin(member?.role) ? [...TABS, ADMIN_TAB] : TABS
  return (
    <div className="flex min-h-dvh flex-col bg-stock">
      <PushBanner />
      <header className="sticky top-0 z-20 bg-navy pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-5">
          <Wordmark className="h-7 w-auto" />
          <button
            className="caps flex h-11 items-center gap-2 rounded-md px-2 text-[0.75rem] text-on-navy-2 hover:text-on-navy"
            onClick={() => void signOut()}
          >
            <LogOut aria-hidden="true" size={16} strokeWidth={2.25} />
            Sign out
          </button>
        </div>
      </header>
      <UpdateBanner />
      <WebPushPrompt />
      {!online && (
        <div role="status" aria-label="Offline" className="bg-[#4a4766] text-white">
          <p className="mx-auto flex max-w-xl items-start gap-2.5 px-5 py-2.5 text-[0.88rem] leading-snug">
            <WifiOff aria-hidden="true" size={17} className="mt-0.5 shrink-0" />
            <span><span className="font-bold">You're offline.</span> Power logging and the OBS remote still work; everything else waits until you're back.</span>
          </p>
        </div>
      )}

      <main className={`mx-auto w-full max-w-xl flex-1 px-4 pb-32 pt-5 ${online ? '' : 'offline'}`}>
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 bg-navy pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto flex max-w-xl">
          {tabs.map(({ to, label, icon: Icon, end }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={end ?? false}
                className={({ isActive }) =>
                  `relative flex h-16 flex-col items-center justify-center gap-1 ${isActive ? 'text-yellow' : 'text-on-navy-2 hover:text-on-navy'}`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span aria-hidden="true" className="absolute inset-x-5 top-0 h-[3px] bg-yellow" />}
                    <Icon aria-hidden="true" size={21} strokeWidth={isActive ? 2.5 : 2} />
                    <span className="caps text-[0.75rem]">{label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
