import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, useMotionValue } from 'motion/react'
import { Button, Heading, SegmentedControl, Text } from '@radix-ui/themes'
import { ChevronLeftIcon, PlayIcon, StopIcon } from '@radix-ui/react-icons'
import { teamsBySeason } from '../data'
import { goHome } from '../lib/router'
import { RowView, type Row } from './Row'
import { GAGS, gagOf, type Fx } from './gags'
import './lab.css'

/** A place to try every elimination gag and first-leg entrance on a small board, before any of it goes into the replay. */
const GROUPS: { title: string; note: string; ids: Fx[] }[] = [
  { title: 'Your ideas', note: 'The five you and Aidan came up with.', ids: ['boulder', 'monster', 'blackhole', 'fire', 'tilt'] },
  { title: 'Five more', note: 'Mine, built in the same spirit.', ids: ['ufo', 'ice', 'balloons', 'wreck', 'shred'] },
  {
    title: 'In the replay today',
    note: 'The four it has now, plus a clearer take on the trapdoor.',
    ids: ['sword', 'anvil', 'smoke', 'trap', 'trapdoor'],
  },
]
const ENTRANCES = [
  { id: 'rise', name: 'Up from the bottom', blurb: 'One at a time, first place first.' },
  { id: 'sides', name: 'From all sides', blurb: 'Each team arrives its own way: spinning, dropping, skidding, zooming, flipping.' },
] as const
type Entrance = (typeof ENTRANCES)[number]['id']
const SPEEDS = [0.5, 1, 2]
const PITCH = 36
const SIZE = 6

export default function Lab() {
  // Six teams off the Season 17 board, in name order. The last row is the one that goes.
  const teams = useMemo(
    () => [...teamsBySeason['17']].sort((a, b) => a.name.localeCompare(b.name)).slice(0, SIZE),
    [],
  )
  const [speed, setSpeed] = useState(1)
  const [fx, setFx] = useState<Fx | null>(null)
  const [gone, setGone] = useState(false)
  const [enter, setEnter] = useState<Entrance | null>(null)
  /** Goes up whenever the board should be drawn afresh. */
  const [epoch, setEpoch] = useState(0)
  const [queue, setQueue] = useState<Fx[]>([])
  const timers = useRef<number[]>([])
  const shuffle = useMotionValue(0)
  const shuffleBeat = useRef(0)

  const clear = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }
  useEffect(() => clear, [])

  const play = useCallback(
    (id: Fx, rest: Fx[] = []) => {
      clear()
      setEnter(null)
      setGone(false)
      setFx(id)
      setQueue(rest)
      setEpoch((e) => e + 1)
      const ms = (gagOf(id).dur / speed) * 1000
      // The row leaves the board when its gag ends, then the board resets for the next one.
      timers.current.push(window.setTimeout(() => setGone(true), ms))
      timers.current.push(
        window.setTimeout(() => {
          setFx(null)
          setGone(false)
          setEpoch((e) => e + 1)
          if (rest.length) timers.current.push(window.setTimeout(() => play(rest[0], rest.slice(1)), 450))
        }, ms + 700),
      )
    },
    [speed],
  )
  const stop = () => {
    clear()
    setQueue([])
    setFx(null)
    setGone(false)
    setEpoch((e) => e + 1)
  }
  const arrive = (kind: Entrance) => {
    clear()
    setQueue([])
    setFx(null)
    setGone(false)
    setEnter(kind)
    setEpoch((e) => e + 1)
  }

  const playing = fx ? gagOf(fx) : null
  const everything = GROUPS.flatMap((g) => g.ids)
  const style = {
    '--pitch': `${PITCH}px`,
    '--speed': speed,
    '--d': `${(playing?.dur ?? 3) / speed}s`,
  } as CSSProperties

  return (
    <div className="lab">
      <div className="lab-col">
        <header className="season-bar">
          <Button variant="ghost" color="gray" size="2" onClick={goHome} className="back">
            <ChevronLeftIcon />
            Seasons
          </Button>
          <div className="season-title">
            <Heading as="h1" size="3" weight="bold">
              Elimination lab
            </Heading>
            <Text size="1" color="gray">
              Try them before they go in
            </Text>
          </div>
          <span />
        </header>

        <div className="lab-stage" style={style}>
          <Text as="div" size="1" weight="bold" className="lab-now" aria-live="polite">
            {playing ? playing.name : enter ? ENTRANCES.find((e) => e.id === enter)!.name : 'Tap a gag to play it'}
          </Text>
          <ol className="rp-board" style={{ height: SIZE * PITCH }} aria-label="Demo standings">
            <AnimatePresence initial={false}>
              {teams.map((team, i) => {
                const last = i === SIZE - 1
                if (last && gone) return null
                const row: Row = { id: team.id, place: i + 1, delta: null, status: last && fx ? 'out' : 'in', from: null }
                return (
                  <RowView
                    // An entrance redraws every row. A gag redraws only the row it plays on.
                    key={`${team.id}-${enter || last ? epoch : 0}`}
                    row={row}
                    team={team}
                    fx={last ? (fx ?? undefined) : undefined}
                    gold={false}
                    index={i}
                    pitch={PITCH}
                    shuffle={shuffle}
                    beat={0}
                    shuffleBeat={shuffleBeat}
                    lag={0}
                    enter={enter ?? undefined}
                  />
                )
              })}
            </AnimatePresence>
          </ol>
        </div>

        <div className="lab-controls">
          <SegmentedControl.Root value={String(speed)} onValueChange={(s) => setSpeed(Number(s))} size="1" aria-label="Speed">
            {SPEEDS.map((s) => (
              <SegmentedControl.Item key={s} value={String(s)}>
                {s === 0.5 ? 'Slow-mo' : `${s}×`}
              </SegmentedControl.Item>
            ))}
          </SegmentedControl.Root>
          {queue.length || playing ? (
            <Button size="1" variant="soft" color="gray" onClick={stop}>
              <StopIcon />
              Stop
            </Button>
          ) : (
            <Button size="1" variant="soft" onClick={() => play(everything[0], everything.slice(1))}>
              <PlayIcon />
              Play them all
            </Button>
          )}
        </div>

        {GROUPS.map((g) => (
          <section className="lab-group" key={g.title}>
            <Heading as="h2" size="2">
              {g.title}
            </Heading>
            <Text as="p" size="1" color="gray">
              {g.note}
            </Text>
            <div className="lab-list">
              {g.ids.map((id) => {
                const gag = gagOf(id)
                return (
                  <button key={id} className="lab-gag" data-on={fx === id} onClick={() => play(id)} aria-pressed={fx === id}>
                    <span className="lab-gag-name">{gag.name}</span>
                    <span className="lab-gag-blurb">{gag.blurb}</span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}

        <section className="lab-group">
          <Heading as="h2" size="2">
            First leg: how the teams arrive
          </Heading>
          <Text as="p" size="1" color="gray">
            Two ways for the board to fill in at the first pit stop, in finishing order.
          </Text>
          <div className="lab-list">
            {ENTRANCES.map((e) => (
              <button key={e.id} className="lab-gag" data-on={enter === e.id} onClick={() => arrive(e.id)} aria-pressed={enter === e.id}>
                <span className="lab-gag-name">{e.name}</span>
                <span className="lab-gag-blurb">{e.blurb}</span>
              </button>
            ))}
          </div>
        </section>

        <Text as="p" size="1" color="gray" align="center" className="lab-foot">
          Nothing here changes the replay yet. {GAGS.length} gags, and counting.
        </Text>
      </div>
    </div>
  )
}
