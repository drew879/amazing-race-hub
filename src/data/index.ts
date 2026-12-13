import seasonsJson from './seasons.json'
import teamsJson from './teams.json'
import photoVersions from 'virtual:photo-versions'

export type Season = {
  n: number
  rating: number
  rank: number
  year: number
  subtitle: string | null
  teamCount: number
  legs: number
  countries: number
  winner: { id: string; name: string; heads: number }
  hasTeams: boolean
  hasReplay: boolean
}

export type Member = { name: string; age: number | null; hometown: string | null; occupation: string | null }

export type Team = {
  id: string
  name: string
  place: number
  relation: string
  members: Member[]
  /** Where the faces sit in the portrait, 0 to 1 on each axis. */
  focal: [number, number]
  /** Leg in which the team left the race. Null for teams that reached the final leg. */
  outLeg: number | null
  /** True when the team left the race without being eliminated. */
  withdrew?: boolean
  /** Earlier seasons this team raced in. */
  before?: number[]
}

export const seasons = seasonsJson as Season[]
export const teamsBySeason = teamsJson as unknown as Record<string, Team[]>
export const seasonByNumber = new Map(seasons.map((s) => [s.n, s]))

const base = import.meta.env.BASE_URL
// The fingerprint changes whenever a team's photos are replaced, so the browser
// fetches the new files instead of showing its cached copies.
const tag = (id: string) => (photoVersions[id] ? `?v=${photoVersions[id]}` : '')
export const portraitUrl = (id: string) => `${base}img/p/${id}.webp${tag(id)}`
export const thumbUrl = (id: string) => `${base}img/t/${id}.webp${tag(id)}`
export const headUrl = (id: string, i: number) => `${base}img/h/${id}-${i}.webp${tag(id)}`

export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
