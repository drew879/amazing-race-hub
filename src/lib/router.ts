import { useSyncExternalStore } from 'react'

export type Route = { name: 'home' } | { name: 'season'; n: number }

function parse(hash: string): Route {
  const m = hash.match(/^#\/season\/(\d+)/)
  if (m) return { name: 'season', n: Number(m[1]) }
  return { name: 'home' }
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return parse(hash)
}

/** True once the app itself has navigated, so "back" can use real history. */
let navigated = false

export function goSeason(n: number) {
  navigated = true
  window.location.hash = `#/season/${n}`
}

export function goHome() {
  if (navigated && window.history.length > 1) window.history.back()
  else window.location.hash = '#/'
}
