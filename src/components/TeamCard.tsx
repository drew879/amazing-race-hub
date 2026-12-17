import { memo } from 'react'
import { Text } from '@radix-ui/themes'
import { ordinal, portraitUrl, type Member, type Team } from '../data'
import type { CardInfo } from '../data/episodes'

/** `info` carries the badge and result line. Without it the card gives nothing away. */
type Props = { team: Team; info?: CardInfo; eager: boolean }

/** One value when the whole team shares it, otherwise one line per value with who it belongs to. */
function lines(members: Member[], pick: (m: Member) => string | number | null): string[] {
  const groups = new Map<string, string[]>()
  for (const m of members) {
    const v = pick(m)
    if (v == null) continue
    groups.set(String(v), [...(groups.get(String(v)) ?? []), m.name])
  }
  if (groups.size === 0) return []
  const [first] = groups
  if (groups.size === 1 && first[1].length === members.length) return [first[0]]
  return [...groups].map(([value, names]) => `${value} (${names.join(', ')})`)
}

function seasonList(seasons: number[]) {
  const names = seasons.map((n) => `Season ${n}`)
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** Badge and result line once the whole season has been seen. */
export function finalInfo(team: Team, legs: number): CardInfo {
  return { place: team.place, medal: true, out: false, label: 'Result', text: resultText(team, legs) }
}

function resultText(team: Team, legs: number) {
  if (team.place === 1) return 'Won the race'
  if (team.outLeg == null) return `Crossed the finish line ${ordinal(team.place)}`
  if (team.withdrew) return `Left the race before leg ${team.outLeg} of ${legs}`
  return `Eliminated in leg ${team.outLeg} of ${legs}`
}

export const TeamCard = memo(function TeamCard({ team, info, eager }: Props) {
  const ages = lines(team.members, (m) => m.age)
  const homes = lines(team.members, (m) => m.hometown)
  const jobs = lines(team.members, (m) => m.occupation)
  return (
    <article className="card" aria-label={team.name} data-out={info?.out || undefined}>
      <div className="card-photo">
        <img
          src={portraitUrl(team.id)}
          alt={`${team.name} team portrait`}
          draggable={false}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          style={{ objectPosition: `${team.focal[0] * 100}% ${team.focal[1] * 100}%` }}
        />
        <div className="card-scrim" />
        {/* Shown on cards further back in the stack, where the big title is covered. */}
        <div className="card-tag" aria-hidden="true">
          {team.name}
        </div>
        {info && (
          <div
            className="place"
            data-place={info.medal && info.place <= 3 ? info.place : undefined}
            data-out={info.out || undefined}
            aria-label={info.medal ? `Finished ${ordinal(info.place)}` : info.out ? 'Out of the race' : `Currently ${ordinal(info.place)}`}
          >
            <span className="place-n">{info.place}</span>
            <span className="place-suffix">{ordinal(info.place).replace(/\d+/, '')}</span>
          </div>
        )}
        {info?.outLabel && <div className="out-label">{info.outLabel}</div>}
        <div className="card-title">
          <span className="relation">{team.relation}</span>
          <h2>{team.name}</h2>
        </div>
      </div>
      <dl className="facts">
        {ages.length > 0 && (
          <Fact
            label="Ages"
            values={[
              ages.length === 1 && team.members.length > 1 && !ages[0].includes('(')
                ? `${team.members.length === 2 ? 'Both' : 'All'} ${ages[0]}`
                : ages.join('  ·  '),
            ]}
          />
        )}
        {homes.length > 0 && <Fact label={homes.length > 1 ? 'Hometowns' : 'Hometown'} values={homes} />}
        {jobs.length > 0 && <Fact label={jobs.length > 1 ? 'Occupations' : 'Occupation'} values={jobs} />}
        {team.before && team.before.length > 0 && <Fact label="Raced before" values={[seasonList(team.before)]} />}
        {info && <Fact label={info.label} values={[info.text]} strong />}
      </dl>
    </article>
  )
})

function Fact({ label, values, strong }: { label: string; values: string[]; strong?: boolean }) {
  return (
    <div className="fact">
      <Text as="div" size="1" weight="medium" color="gray" asChild>
        <dt>{label}</dt>
      </Text>
      <dd>
        {values.map((v) => (
          <Text as="div" size="2" weight={strong ? 'medium' : 'regular'} key={v}>
            {v}
          </Text>
        ))}
      </dd>
    </div>
  )
}
