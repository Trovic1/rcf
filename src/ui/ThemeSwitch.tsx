import { Monitor, Moon, Sun } from 'lucide-react'
import { useThemePref, type ThemePref } from '../lib/theme'

const OPTIONS: Array<{ value: ThemePref; label: string; icon: typeof Sun }> = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
]

/** System / Light / Dark, remembered on this phone. */
export default function ThemeSwitch() {
  const [pref, setPref] = useThemePref()
  return (
    <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-1 rounded-md bg-stock p-1">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const on = pref === value
        return (
          <button key={value} role="radio" aria-checked={on} onClick={() => setPref(value)}
            className={`caps flex min-h-11 items-center justify-center gap-1.5 rounded text-[0.75rem] ${on ? 'bg-navy text-yellow' : 'text-ink-2'}`}>
            <Icon aria-hidden="true" size={14} strokeWidth={2.25} /> {label}
          </button>
        )
      })}
    </div>
  )
}
