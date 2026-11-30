import { useState } from 'react'

// Per-device UI preferences: storage can be unavailable or hold stale values, so reads fall back
// to `initial` and failed writes only cost persistence.
export function useStoredState<T extends string | boolean>(key: string, initial: T, accepts: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      const parsed: unknown = raw === null ? undefined : JSON.parse(raw)
      return accepts(parsed) ? parsed : initial
    } catch {
      return initial
    }
  })
  const store = (next: T) => {
    setValue(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      return
    }
  }
  return [value, store] as const
}
