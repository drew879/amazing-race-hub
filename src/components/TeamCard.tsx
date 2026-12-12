import { memo } from 'react'
import { Text } from '@radix-ui/themes'
import { ordinal, portraitUrl, type Member, type Team } from '../data'

type Props = { team: Team; showResult: boolean; legs: number; eager: boolean }

/** One value when the pair shares it, otherwise one line per person. */
function lines(members: Member[], pick: (m: Member) => string | number | null): string[] {
  const values = members.map(pick)
  const known = values.filter((v) => v != null)
  if (known.length === 0) return []
  if (known.length === members.length && known.every((v) => v === known[0])) return [String(known[0])]
  if (known.length === 1 && members.length > 1) {
    const i = values.findIndex((v) => v != null)
    return [`${values[i]} (${members[i].name})`]
  }
  return members.flatMap((m, i) => (values[i] == null ? [] : [`${values[i]} (${m.name})`]))
}

function resultText(team: Team, legs: number) {
  if (team.place === 1) return 'Won the race'
  if (team.outLeg == null) return `Crossed the finish line ${ordinal(team.place)}`
  return `Eliminated in leg ${team.outLeg} of ${legs}`
}

export const TeamCard = memo(function TeamCard({ team, showResult, legs, eager }: Props) {
  const ages = lines(team.members, (m) => m.age)
  const homes = lines(team.members, (m) => m.hometown)
  const jobs = lines(team.members, (m) => m.occupation)
  return (
    <article className="card" aria-label={team.name}>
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
        {showResult && (
          <div className="place" data-place={team.place <= 3 ? team.place : undefined} aria-label={`Finished ${ordinal(team.place)}`}>
            <span className="place-n">{team.place}</span>
            <span className="place-suffix">{ordinal(team.place).replace(/\d+/, '')}</span>
          </div>
        )}
        <div className="card-title">
          <span className="relation">{team.relation}</span>
          <h2>{team.name}</h2>
        </div>
      </div>
      <dl className="facts">
        {ages.length > 0 && (
          <Fact label="Ages" values={[ages.length === 1 && team.members.length > 1 && !ages[0].includes('(') ? `Both ${ages[0]}` : ages.join('  ·  ')]} />
        )}
        {homes.length > 0 && <Fact label={homes.length > 1 ? 'Hometowns' : 'Hometown'} values={homes} />}
        {jobs.length > 0 && <Fact label={jobs.length > 1 ? 'Occupations' : 'Occupation'} values={jobs} />}
        {showResult && <Fact label="Result" values={[resultText(team, legs)]} strong />}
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
