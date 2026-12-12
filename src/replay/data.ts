import replayJson from '../data/replay.json'

export type Stop = { place: string; country: string; lat: number; lon: number }

export type ReplayLeg = {
  n: number
  to: Stop
  /** Team ids in the order they checked in at the pit stop. */
  order: string[]
  /** Teams eliminated at the end of this leg. */
  out: string[]
  /** Teams that came last on a non-elimination leg and kept racing. */
  saved: string[]
  /** Teams that left the race before this leg without being eliminated. */
  left?: string[]
  /** Eliminated teams that were brought back for this leg. */
  back?: string[]
}

export type ReplayData = { start: Stop; legs: ReplayLeg[] }

export const replays = replayJson as Record<string, ReplayData>
