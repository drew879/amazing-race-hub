import { useEffect, useState } from 'react'

/** A piece of state remembered on this device. */
export function useStored<T>(key: string, initial: T, valid?: (v: unknown) => boolean) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      if (raw != null) {
        const v = JSON.parse(raw)
        if (!valid || valid(v)) return v as T
      }
    } catch {}
    return initial
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {}
  }, [key, value])
  return [value, setValue] as const
}
