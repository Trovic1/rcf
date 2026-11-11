import { useEffect, useState } from 'react'

export type ThemePref = 'system' | 'light' | 'dark'

const KEY = 'rcf.theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'
const EVENT = 'rcf:theme'

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

function systemIsDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches
}

/** The theme actually shown: the saved choice, or the phone's setting for "system". */
export function resolveTheme(pref: ThemePref = getThemePref()): 'light' | 'dark' {
  return pref === 'system' ? (systemIsDark() ? 'dark' : 'light') : pref
}

export function applyTheme(): void {
  document.documentElement.dataset.theme = resolveTheme()
}

export function setThemePref(pref: ThemePref): void {
  try {
    if (pref === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {
    // private mode etc.: still applies for this visit
  }
  applyTheme()
  window.dispatchEvent(new Event(EVENT))
}

/** Call once before the first render; follows the phone's dark-mode switch while "system" is chosen. */
export function initTheme(): void {
  applyTheme()
  if (typeof window.matchMedia === 'function') {
    window.matchMedia(DARK_QUERY).addEventListener?.('change', () => getThemePref() === 'system' && applyTheme())
  }
}

export function useThemePref(): [ThemePref, (pref: ThemePref) => void] {
  const [pref, setPref] = useState(getThemePref)
  useEffect(() => {
    const sync = () => setPref(getThemePref())
    window.addEventListener(EVENT, sync)
    return () => window.removeEventListener(EVENT, sync)
  }, [])
  return [pref, setThemePref]
}
