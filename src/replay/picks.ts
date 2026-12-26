import { useMemo } from 'react'
import { readStored, useStored } from '../lib/prefs'
import { GAGS, type Fx } from './gags'

/** Which gags this device wants in its replays. */
const KEY = 'hub.gags'
export const ALL: Fx[] = GAGS.map((g) => g.id)

/** What is stored: a list of gag ids, or null for all of them, which also covers any gag added later. */
type Stored = Fx[] | null
const valid = (v: unknown) => v === null || Array.isArray(v)
/** Drops anything stored that is not a gag, and puts the rest in list order. */
const clean = (stored: Stored) => (stored ? ALL.filter((id) => stored.includes(id)) : ALL)

/** The picks as they stand now, for a replay that is about to open. */
export const readPicks = () => clean(readStored<Stored>(KEY, null, valid))

export function usePicks() {
  const [stored, setStored] = useStored<Stored>(KEY, null, valid)
  const picks = useMemo(() => clean(stored), [stored])
  const setPicks = (ids: Fx[]) => setStored(ids.length === ALL.length ? null : ids)
  const toggle = (id: Fx) => setPicks(picks.includes(id) ? picks.filter((p) => p !== id) : [...picks, id])
  return { picks, setPicks, toggle }
}
