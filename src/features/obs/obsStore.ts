import { useSyncExternalStore } from 'react'
import { ObsController, type ObsConfig, type ObsState } from './obsClient'

/** One OBS connection for the whole app, so switching tabs doesn't drop it. */
export const obs = new ObsController()

export function useObs(): ObsState {
  return useSyncExternalStore(obs.subscribe, obs.getState)
}

const KEY = 'rcf.obs.connection'

export function loadSavedConnection(): ObsConfig | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as ObsConfig) : null
  } catch {
    return null
  }
}

export function saveConnection(config: ObsConfig) {
  localStorage.setItem(KEY, JSON.stringify(config))
}
