import episodesJson from './episodes.json'
import { ordinal, type Team } from './index'
import type { ReplayData } from '../replay/data'

export type Episode = {
  /** Episode title. */
  t: string
  /** Legs fully finished once this episode has aired. */
  done: number
  /** Only on an episode that ends partway through a leg: the order at the break, or null when nobody recorded one. */
  mid?: string[] | null
}

const bySeason = episodesJson as Record<string, Episode[]>
export const episodesOf = (n: number): Episode[] => bySeason[String(n)] ?? []

/** How far into a season the household is. */
export type Watch =
  | { state: 'unseen'; ep: 0; total: number }
  | { state: 'seen'; ep: number; total: number }
  | { state: 'progress'; ep: number; total: number; episode: Episode }

export function watchOf(n: number, seen: ReadonlySet<number>, progress: ReadonlyMap<number, number>): Watch {
  const eps = episodesOf(n)
  const total = eps.length
  if (seen.has(n)) return { state: 'seen', ep: total, total }
  const ep = Math.min(progress.get(n) ?? 0, total - 1)
  if (ep < 1) return { state: 'unseen', ep: 0, total }
  return { state: 'progress', ep, total, episode: eps[ep - 1] }
}

/** The episode that shows the end of a leg. */
const episodeEnding = (eps: Episode[], leg: number) => eps.findIndex((e) => e.done >= leg) + 1
/** The episode that shows the start of a leg. */
const episodeStarting = (eps: Episode[], leg: number) =>
  eps.findIndex((e) => e.done + (e.mid !== undefined ? 1 : 0) >= leg) + 1

export type Standing = {
  /** Teams still racing, leader first. Empty until a first order exists. */
  racing: string[]
  /** Teams no longer racing, the most recent to go first. */
  out: { id: string; leg: number; left: boolean }[]
  /** The episode the order of the racing teams comes from. */
  asOf: number
  /** True when that order was taken at the break in a leg, with nobody checked in yet. */
  atBreak: boolean
}

/** Where every team stands once `ep` episodes have been seen. Uses nothing from later in the season. */
export function standingAfter(data: ReplayData, teams: Team[], eps: Episode[], ep: number): Standing {
  const episode = eps[ep - 1]
  const done = episode.done
  let racing = teams.map((t) => t.id)
  let out: Standing['out'] = []
  /** The field as a leg sets off: anyone who left is gone, anyone brought back is in again. */
  const setOff = (leg: ReplayData['legs'][number]) => {
    for (const id of leg.left ?? []) out.unshift({ id, leg: leg.n, left: true })
    out = out.filter((o) => !leg.back?.includes(o.id))
    racing = [...racing.filter((id) => !leg.left?.includes(id)), ...(leg.back ?? [])]
  }
  for (const leg of data.legs.slice(0, done)) {
    setOff(leg)
    racing = leg.order.filter((id) => !leg.out.includes(id))
    // Two teams out on one leg: the one that checked in later sits lower.
    out.unshift(...leg.order.filter((id) => leg.out.includes(id)).map((id) => ({ id, leg: leg.n, left: false })))
  }
  let asOf = episodeEnding(eps, done)
  let atBreak = false
  if (episode.mid) {
    setOff(data.legs[done])
    racing = episode.mid
    asOf = ep
    atBreak = true
  }
  if (done === 0 && !atBreak) racing = []
  return { racing, out, asOf, atBreak }
}

export type CardInfo = {
  /** Number on the card's badge. */
  place: number
  /** Gold for first and an accent for second and third: only once the race is over. */
  medal: boolean
  /** The team is no longer racing. */
  out: boolean
  /** Written on the photo of a team that is out. */
  outLabel?: string
  label: string
  text: string
}

/** Badge and result line for every team of a season under way. */
export function standingInfo(standing: Standing, eps: Episode[]): Map<string, CardInfo> {
  const info = new Map<string, CardInfo>()
  const { racing, out, asOf, atBreak } = standing
  racing.forEach((id, i) => {
    const where = atBreak ? `at the break in episode ${asOf}` : `after episode ${asOf}`
    info.set(id, {
      place: i + 1,
      medal: false,
      out: false,
      label: 'Standing',
      text: `${ordinal(i + 1)} of ${racing.length} ${where}`,
    })
  })
  out.forEach((o, i) => {
    info.set(o.id, {
      place: racing.length + i + 1,
      medal: false,
      out: true,
      outLabel: o.left ? 'Left the race' : 'Eliminated',
      label: 'Result',
      text: o.left
        ? `Left the race in episode ${episodeStarting(eps, o.leg)}`
        : `Eliminated in episode ${episodeEnding(eps, o.leg)}`,
    })
  })
  return info
}
