import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

/**
 * The shared "seen" list lives in data/seen.json in the GitHub repo, as
 * { "seen": [17, 18], "progress": { "23": 5 } }: whole seasons seen, and episodes seen of a season under way.
 * Every device reads it. A device that holds an access token can also save to it.
 * Until the repo file can be reached, the list is kept on this device only.
 */
export const REPO = 'drew879/amazing-race-hub'
const FILE = 'data/seen.json'
const API = `https://api.github.com/repos/${REPO}/contents/${FILE}`
const DEFAULT_SEEN = [17, 18, 19, 20, 21, 22, 33]
const K_CACHE = 'hub.seen'
const K_PROGRESS = 'hub.progress'
const K_TOKEN = 'hub.token'

export type SyncMode =
  | 'loading'
  | 'local' // repo file not reachable: saved on this device only
  | 'viewer' // shared list loaded, no token on this device
  | 'editor' // shared list loaded, this device can save
export type SaveState = 'idle' | 'saving' | 'error'

/** Episodes seen of each season under way. A season is never both here and in the seen list. */
export type Progress = Record<string, number>
type Lists = { list: number[]; progress: Progress }
/** What a save changes: one season becomes seen, unseen, or seen up to an episode. */
type Change = { n: number; to: 'seen' | 'unseen' | number }

function cleanProgress(v: unknown, seen: number[]): Progress {
  const out: Progress = {}
  if (v && typeof v === 'object' && !Array.isArray(v))
    for (const [k, e] of Object.entries(v))
      if (/^\d+$/.test(k) && Number.isInteger(e) && (e as number) > 0 && !seen.includes(Number(k))) out[k] = e as number
  return out
}

function change(lists: Lists, { n, to }: Change): Lists {
  const list = lists.list.filter((x) => x !== n)
  const progress = { ...lists.progress }
  delete progress[String(n)]
  if (to === 'seen') list.push(n)
  else if (to !== 'unseen') progress[String(n)] = to
  return { list: [...new Set(list)].sort((a, b) => a - b), progress }
}

type Ctx = {
  seen: ReadonlySet<number>
  /** Season number to episodes seen, for seasons under way. */
  progress: ReadonlyMap<number, number>
  mode: SyncMode
  save: SaveState
  canEdit: boolean
  setSeen: (n: number, value: boolean) => void
  /** Episodes seen of a season: none makes it unseen, all of them makes it seen. */
  setEpisodes: (n: number, episodes: number, total: number) => void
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
const readProgress = (seen: number[]): Progress => {
  try {
    return cleanProgress(JSON.parse(localStorage.getItem(K_PROGRESS) || 'null'), seen)
  } catch {
    return {}
  }
}
const remember = (lists: Lists) => {
  try {
    localStorage.setItem(K_CACHE, JSON.stringify(lists.list))
    localStorage.setItem(K_PROGRESS, JSON.stringify(lists.progress))
  } catch {}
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
  return { list: list as number[], progress: cleanProgress(parsed?.progress, list), sha: String(body.sha) }
}

async function pushRemote(token: string, lists: Lists, sha: string) {
  const content = JSON.stringify({ seen: lists.list, progress: lists.progress }, null, 2) + '\n'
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
  const [lists, setLists] = useState<Lists>(() => {
    const list = readCache()
    return { list, progress: readProgress(list) }
  })
  const [mode, setMode] = useState<SyncMode>('loading')
  const [save, setSave] = useState<SaveState>('idle')
  const token = useRef<string | null>(readToken())
  const sha = useRef<string | null>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())

  const apply = useCallback((next: Lists) => {
    const clean = { list: [...new Set(next.list)].sort((a, b) => a - b), progress: next.progress }
    setLists(clean)
    remember(clean)
  }, [])

  const load = useCallback(async () => {
    try {
      const remote = await fetchRemote(token.current)
      sha.current = remote.sha
      apply({ list: remote.list, progress: remote.progress })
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

  const commit = useCallback(
    (c: Change) => {
      if (!canEdit) return
      setLists((prev) => {
        const next = change(prev, c)
        remember(next)
        return next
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
            sha.current = await pushRemote(t, change(remote, c), remote.sha)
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
  const setSeen = useCallback((n: number, value: boolean) => commit({ n, to: value ? 'seen' : 'unseen' }), [commit])
  const setEpisodes = useCallback(
    (n: number, episodes: number, total: number) =>
      commit({ n, to: episodes >= total ? 'seen' : episodes <= 0 ? 'unseen' : Math.round(episodes) }),
    [commit],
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

  const seen = useMemo(() => new Set(lists.list), [lists.list])
  const progress = useMemo(
    () => new Map(Object.entries(lists.progress).map(([k, v]) => [Number(k), v])),
    [lists.progress],
  )
  const value = useMemo(
    () => ({ seen, progress, mode, save, canEdit, setSeen, setEpisodes, connect, disconnect }),
    [seen, progress, mode, save, canEdit, setSeen, setEpisodes, connect, disconnect],
  )
  return <SeenContext.Provider value={value}>{children}</SeenContext.Provider>
}

export function useSeen() {
  const ctx = useContext(SeenContext)
  if (!ctx) throw new Error('useSeen needs SeenProvider')
  return ctx
}
