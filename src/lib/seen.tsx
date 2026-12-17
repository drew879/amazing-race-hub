import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

/**
 * The shared "seen" list lives in data/seen.json in the GitHub repo, as
 * { "seen": [17, 18], "progress": { "23": 5 } }: whole seasons seen, and episodes seen of a season under way.
 * Every device reads it. A device that holds an access token also saves to it.
 *
 * A change made on a device is kept on that device until the shared list holds it, so it survives a
 * refresh, a failed save, and a device with no token at all.
 */
export const REPO = 'drew879/amazing-race-hub'
const FILE = 'data/seen.json'
const API = `https://api.github.com/repos/${REPO}/contents/${FILE}`
/** A plain copy of the file, for when the API turns an anonymous reader away. It can lag by a few minutes. */
const RAW = `https://raw.githubusercontent.com/${REPO}/main/${FILE}`
const DEFAULT_SEEN = [17, 18, 19, 20, 21, 22, 33]
const K_CACHE = 'hub.seen'
const K_PROGRESS = 'hub.progress'
const K_PENDING = 'hub.pending'
const K_TOKEN = 'hub.token'

export type SyncMode =
  | 'loading'
  | 'local' // shared list not reachable: this device shows its own copy
  | 'viewer' // shared list loaded, no token: changes made here stay on this device
  | 'editor' // shared list loaded, and this device saves to it
export type SaveState = 'idle' | 'saving' | 'error'

/** Episodes seen of each season under way. A season is never both here and in the seen list. */
export type Progress = Record<string, number>
type Lists = { list: number[]; progress: Progress }
/** Where one season stands: seen, unseen, or seen up to an episode. */
type Value = 'seen' | 'unseen' | number
type Change = { n: number; to: Value }
/** Changes made on this device that the shared list does not hold yet. `base` is what the shared list said at the time. */
type Pending = Record<string, { to: Value; base: Value }>

const isValue = (v: unknown): v is Value => v === 'seen' || v === 'unseen' || (Number.isInteger(v) && (v as number) > 0)

function cleanProgress(v: unknown, seen: number[]): Progress {
  const out: Progress = {}
  if (v && typeof v === 'object' && !Array.isArray(v))
    for (const [k, e] of Object.entries(v))
      if (/^\d+$/.test(k) && Number.isInteger(e) && (e as number) > 0 && !seen.includes(Number(k))) out[k] = e as number
  return out
}

const valueOf = (lists: Lists, n: number): Value => (lists.list.includes(n) ? 'seen' : (lists.progress[String(n)] ?? 'unseen'))

function change(lists: Lists, { n, to }: Change): Lists {
  const list = lists.list.filter((x) => x !== n)
  const progress = { ...lists.progress }
  delete progress[String(n)]
  if (to === 'seen') list.push(n)
  else if (to !== 'unseen') progress[String(n)] = to
  return { list: [...new Set(list)].sort((a, b) => a - b), progress }
}

const withPending = (lists: Lists, pending: Pending) =>
  Object.entries(pending).reduce((l, [n, p]) => change(l, { n: Number(n), to: p.to }), lists)

type Ctx = {
  seen: ReadonlySet<number>
  /** Season number to episodes seen, for seasons under way. */
  progress: ReadonlyMap<number, number>
  mode: SyncMode
  save: SaveState
  /** Why the last save to the shared list failed. */
  saveError: string | null
  /** Changes on this device that the shared list does not hold. */
  unsaved: number
  setSeen: (n: number, value: boolean) => void
  /** Episodes seen of a season: none makes it unseen, all of them makes it seen. */
  setEpisodes: (n: number, episodes: number, total: number) => void
  /** Try the save to the shared list again. */
  retry: () => void
  connect: (token: string) => Promise<string | null>
  disconnect: () => void
}

const SeenContext = createContext<Ctx | null>(null)

const read = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}
const readShared = (): Lists => {
  const v = read(K_CACHE)
  const list = Array.isArray(v) && v.every((x) => Number.isInteger(x)) ? (v as number[]) : DEFAULT_SEEN
  return { list, progress: cleanProgress(read(K_PROGRESS), list) }
}
const readPending = (): Pending => {
  const v = read(K_PENDING)
  const out: Pending = {}
  if (v && typeof v === 'object' && !Array.isArray(v))
    for (const [k, p] of Object.entries(v as Record<string, any>))
      if (/^\d+$/.test(k) && p && isValue(p.to) && isValue(p.base)) out[k] = { to: p.to, base: p.base }
  return out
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

const parseLists = (parsed: any): Lists => {
  const list = Array.isArray(parsed?.seen) ? (parsed.seen.filter((x: unknown) => Number.isInteger(x)) as number[]) : []
  return { list, progress: cleanProgress(parsed?.progress, list) }
}

async function fetchRemote(token: string | null): Promise<Lists & { sha: string | null }> {
  try {
    const res = await fetch(`${API}?t=${Date.now()}`, { headers: headers(token), cache: 'no-store' })
    if (!res.ok) throw new Error(String(res.status))
    const body = await res.json()
    return { ...parseLists(JSON.parse(atob(String(body.content).replace(/\s/g, '')))), sha: String(body.sha) }
  } catch (e) {
    // GitHub limits how often a reader with no token may ask. The plain copy of the file has no such limit.
    if (token) throw e
    const res = await fetch(RAW, { cache: 'no-store' })
    if (!res.ok) throw new Error(String(res.status))
    return { ...parseLists(await res.json()), sha: null }
  }
}

async function pushRemote(token: string, lists: Lists, sha: string) {
  const content = JSON.stringify({ seen: lists.list, progress: lists.progress }, null, 2) + '\n'
  const res = await fetch(API, {
    method: 'PUT',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Update seen seasons', content: btoa(content), sha }),
  })
  if (!res.ok) throw new Error(String(res.status))
}

function reason(e: unknown) {
  const status = e instanceof Error ? e.message : ''
  if (status === '401') return 'GitHub did not accept the access token. It may have expired.'
  if (status === '404') return 'The access token is not allowed to reach this repository. Add the repository to the token on GitHub.'
  if (status === '403')
    return 'The access token can read the repository but not save to it. On GitHub, set its Contents permission to read and write.'
  if (status === '409' || status === '422') return 'The shared list changed at the same moment.'
  return 'GitHub could not be reached.'
}

export function SeenProvider({ children }: { children: ReactNode }) {
  // The shared list as last read, and this device's changes on top of it.
  const [shared, setSharedState] = useState<Lists>(readShared)
  const [pending, setPendingState] = useState<Pending>(readPending)
  const [mode, setMode] = useState<SyncMode>('loading')
  const [save, setSave] = useState<SaveState>('idle')
  const [saveError, setSaveError] = useState<string | null>(null)
  const sharedRef = useRef(shared)
  const pendingRef = useRef(pending)
  const token = useRef<string | null>(readToken())
  const queue = useRef<Promise<void>>(Promise.resolve())

  const setShared = useCallback((next: Lists) => {
    sharedRef.current = next
    setSharedState(next)
    write(K_CACHE, next.list)
    write(K_PROGRESS, next.progress)
  }, [])
  const setPending = useCallback((next: Pending) => {
    pendingRef.current = next
    setPendingState(next)
    write(K_PENDING, next)
  }, [])

  /** Saves this device's changes to the shared list. Saves run one at a time, each built on the newest copy of the file. */
  const flush = useCallback(() => {
    if (!token.current) return
    setSave('saving')
    queue.current = queue.current.then(async () => {
      const t = token.current
      if (!t) return setSave('idle')
      let failure: unknown = null
      for (let attempt = 0; attempt < 3; attempt++) {
        const sent = pendingRef.current
        try {
          const remote = await fetchRemote(t)
          const next = withPending(remote, sent)
          const same = JSON.stringify([next.list, next.progress]) === JSON.stringify([remote.list, remote.progress])
          if (!same) await pushRemote(t, next, remote.sha!)
          setShared(next)
          // Anything changed again while the save was on its way stays queued for the next one.
          const left = { ...pendingRef.current }
          for (const [n, p] of Object.entries(sent)) if (left[n]?.to === p.to) delete left[n]
          setPending(left)
          setSaveError(null)
          setSave('idle')
          return
        } catch (e) {
          failure = e
          const status = e instanceof Error ? e.message : ''
          if (status === '401' || status === '403' || status === '404') break // a retry cannot fix the token
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)))
        }
      }
      setSaveError(reason(failure))
      setSave('error')
    })
  }, [setShared, setPending])

  const load = useCallback(async () => {
    try {
      const remote = await fetchRemote(token.current)
      setShared({ list: remote.list, progress: remote.progress })
      // Keep this device's changes, except where the shared list already agrees, or, on a device that
      // cannot save, where someone else has changed that season since.
      const kept: Pending = {}
      for (const [n, p] of Object.entries(pendingRef.current)) {
        const now = valueOf(remote, Number(n))
        if (p.to === now) continue
        if (!token.current && now !== p.base) continue
        kept[n] = p
      }
      setPending(kept)
      setMode(token.current ? 'editor' : 'viewer')
      if (token.current && Object.keys(kept).length) flush()
    } catch {
      setMode((m) => (m === 'loading' ? 'local' : m))
    }
  }, [setShared, setPending, flush])

  useEffect(() => {
    load()
    const onShow = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  const commit = useCallback(
    ({ n, to }: Change) => {
      const before = pendingRef.current[String(n)]
      setPending({ ...pendingRef.current, [String(n)]: { to, base: before?.base ?? valueOf(sharedRef.current, n) } })
      flush()
    },
    [setPending, flush],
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
        await load() // also sends any changes this device was holding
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
    setSaveError(null)
    setMode((m) => (m === 'editor' ? 'viewer' : m))
  }, [])

  const lists = useMemo(() => withPending(shared, pending), [shared, pending])
  const seen = useMemo(() => new Set(lists.list), [lists])
  const progress = useMemo(() => new Map(Object.entries(lists.progress).map(([k, v]) => [Number(k), v])), [lists])
  const unsaved = Object.keys(pending).length
  const value = useMemo(
    () => ({ seen, progress, mode, save, saveError, unsaved, setSeen, setEpisodes, retry: flush, connect, disconnect }),
    [seen, progress, mode, save, saveError, unsaved, setSeen, setEpisodes, flush, connect, disconnect],
  )
  return <SeenContext.Provider value={value}>{children}</SeenContext.Provider>
}

export function useSeen() {
  const ctx = useContext(SeenContext)
  if (!ctx) throw new Error('useSeen needs SeenProvider')
  return ctx
}
