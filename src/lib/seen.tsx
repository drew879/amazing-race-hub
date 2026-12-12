import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

/**
 * The shared "seen" list lives in data/seen.json in the GitHub repo.
 * Every device reads it. A device that holds an access token can also save to it.
 * Until the repo file can be reached, the list is kept on this device only.
 */
export const REPO = 'drew879/amazing-race-hub'
const FILE = 'data/seen.json'
const API = `https://api.github.com/repos/${REPO}/contents/${FILE}`
const DEFAULT_SEEN = [17, 18, 19, 20, 21, 22, 33]
const K_CACHE = 'hub.seen'
const K_TOKEN = 'hub.token'

export type SyncMode =
  | 'loading'
  | 'local' // repo file not reachable: saved on this device only
  | 'viewer' // shared list loaded, no token on this device
  | 'editor' // shared list loaded, this device can save
export type SaveState = 'idle' | 'saving' | 'error'

type Ctx = {
  seen: ReadonlySet<number>
  mode: SyncMode
  save: SaveState
  canEdit: boolean
  setSeen: (n: number, value: boolean) => void
  connect: (token: string) => Promise<string | null>
  disconnect: () => void
}

const SeenContext = createContext<Ctx | null>(null)

const readCache = (): number[] => {
  try {
    const v = JSON.parse(localStorage.getItem(K_CACHE) || 'null')
    if (Array.isArray(v) && v.every((x) => Number.isInteger(x))) return v
  } catch {}
  return DEFAULT_SEEN
}
const readToken = () => {
  try {
    return localStorage.getItem(K_TOKEN)
  } catch {
    return null
  }
}

const headers = (token: string | null): Record<string, string> => ({
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
})

async function fetchRemote(token: string | null) {
  const res = await fetch(`${API}?t=${Date.now()}`, { headers: headers(token), cache: 'no-store' })
  if (!res.ok) throw new Error(String(res.status))
  const body = await res.json()
  const parsed = JSON.parse(atob(String(body.content).replace(/\s/g, '')))
  const list = Array.isArray(parsed?.seen) ? parsed.seen.filter((x: unknown) => Number.isInteger(x)) : []
  return { list: list as number[], sha: String(body.sha) }
}

async function pushRemote(token: string, list: number[], sha: string) {
  const content = JSON.stringify({ seen: list }, null, 2) + '\n'
  const res = await fetch(API, {
    method: 'PUT',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Update seen seasons', content: btoa(content), sha }),
  })
  if (!res.ok) throw new Error(String(res.status))
  const body = await res.json()
  return String(body.content.sha)
}

export function SeenProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<number[]>(readCache)
  const [mode, setMode] = useState<SyncMode>('loading')
  const [save, setSave] = useState<SaveState>('idle')
  const token = useRef<string | null>(readToken())
  const sha = useRef<string | null>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())

  const apply = useCallback((next: number[]) => {
    const sorted = [...new Set(next)].sort((a, b) => a - b)
    setList(sorted)
    try {
      localStorage.setItem(K_CACHE, JSON.stringify(sorted))
    } catch {}
    return sorted
  }, [])

  const load = useCallback(async () => {
    try {
      const remote = await fetchRemote(token.current)
      sha.current = remote.sha
      apply(remote.list)
      setMode(token.current ? 'editor' : 'viewer')
    } catch {
      setMode((m) => (m === 'loading' ? 'local' : m))
    }
  }, [apply])

  useEffect(() => {
    load()
    const onShow = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  const canEdit = mode === 'local' || mode === 'editor'

  const setSeen = useCallback(
    (n: number, value: boolean) => {
      if (!canEdit) return
      setList((prev) => {
        const next = value ? [...prev, n] : prev.filter((x) => x !== n)
        const sorted = [...new Set(next)].sort((a, b) => a - b)
        try {
          localStorage.setItem(K_CACHE, JSON.stringify(sorted))
        } catch {}
        return sorted
      })
      if (mode !== 'editor' || !token.current) return
      // Saves run one at a time, each built on the newest copy of the shared file.
      setSave('saving')
      queue.current = queue.current.then(async () => {
        const t = token.current
        if (!t) return
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const remote = await fetchRemote(t)
            const merged = value ? [...remote.list, n] : remote.list.filter((x) => x !== n)
            const sorted = [...new Set(merged)].sort((a, b) => a - b)
            sha.current = await pushRemote(t, sorted, remote.sha)
            setSave('idle')
            return
          } catch {
            await new Promise((r) => setTimeout(r, 400 * (attempt + 1)))
          }
        }
        setSave('error')
      })
    },
    [canEdit, mode],
  )

  const connect = useCallback(
    async (value: string) => {
      const t = value.trim()
      if (!t) return 'Paste the access token first.'
      try {
        const res = await fetch(`https://api.github.com/repos/${REPO}`, { headers: headers(t) })
        if (res.status === 401) return 'GitHub did not accept that token.'
        if (!res.ok) return 'That token cannot see the repository.'
        const repo = await res.json()
        if (!repo?.permissions?.push) return 'That token can read the repository but cannot save to it.'
        token.current = t
        try {
          localStorage.setItem(K_TOKEN, t)
        } catch {}
        await load()
        setMode('editor')
        return null
      } catch {
        return 'Could not reach GitHub. Check the connection and try again.'
      }
    },
    [load],
  )

  const disconnect = useCallback(() => {
    token.current = null
    try {
      localStorage.removeItem(K_TOKEN)
    } catch {}
    setSave('idle')
    setMode((m) => (m === 'editor' ? 'viewer' : m))
  }, [])

  const seen = useMemo(() => new Set(list), [list])
  const value = useMemo(
    () => ({ seen, mode, save, canEdit, setSeen, connect, disconnect }),
    [seen, mode, save, canEdit, setSeen, connect, disconnect],
  )
  return <SeenContext.Provider value={value}>{children}</SeenContext.Provider>
}

export function useSeen() {
  const ctx = useContext(SeenContext)
  if (!ctx) throw new Error('useSeen needs SeenProvider')
  return ctx
}
