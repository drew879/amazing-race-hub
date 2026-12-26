import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, useMotionValue } from 'motion/react'
import { Button, Heading, SegmentedControl, Switch, Text } from '@radix-ui/themes'
import { ChevronLeftIcon, PlayIcon, StopIcon } from '@radix-ui/react-icons'
import { teamsBySeason } from '../data'
import { goHome } from '../lib/router'
import { RowView, type Row } from './Row'
import { GAGS, gagOf, type Fx } from './gags'
import { ALL, usePicks } from './picks'
import './lab.css'

const SPEEDS = [0.5, 1, 2]
const PITCH = 36
const SIZE = 6

/** Where you pick the ways a team can leave the board in your replays, and try each one on a small board. */
export default function Lab() {
  // Six teams off the Season 17 board, in name order. The last row is the one that goes.
  const teams = useMemo(
    () => [...teamsBySeason['17']].sort((a, b) => a.name.localeCompare(b.name)).slice(0, SIZE),
    [],
  )
  const { picks, setPicks, toggle } = usePicks()
  const [speed, setSpeed] = useState(1)
  const [fx, setFx] = useState<Fx | null>(null)
  const [gone, setGone] = useState(false)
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

  const playing = fx ? gagOf(fx) : null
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
              Pick your animations
            </Heading>
            <Text size="1" color="gray">
              For when a team goes out
            </Text>
          </div>
          <span />
        </header>

        <div className="lab-stage" style={style}>
          <Text as="div" size="1" weight="bold" className="lab-now" aria-live="polite">
            {playing ? playing.name : 'Tap a name to watch it'}
          </Text>
          <ol className="rp-board" style={{ height: SIZE * PITCH }} aria-label="Demo standings">
            <AnimatePresence initial={false}>
              {teams.map((team, i) => {
                const last = i === SIZE - 1
                if (last && gone) return null
                const row: Row = { id: team.id, place: i + 1, delta: null, status: last && fx ? 'out' : 'in', from: null }
                return (
                  <RowView
                    // Only the row the gag plays on is drawn afresh.
                    key={`${team.id}-${last ? epoch : 0}`}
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
            <Button size="1" variant="soft" onClick={() => play(ALL[0], ALL.slice(1))}>
              <PlayIcon />
              Play them all
            </Button>
          )}
        </div>

        <section className="lab-picks">
          <div className="lab-picks-head">
            <Heading as="h2" size="4" aria-live="polite">
              {picks.length} of {ALL.length} in your replays
            </Heading>
            <div className="lab-picks-all">
              <Button size="2" variant="soft" disabled={picks.length === ALL.length} onClick={() => setPicks(ALL)}>
                All on
              </Button>
              <Button size="2" variant="soft" color="gray" disabled={picks.length === 0} onClick={() => setPicks([])}>
                All off
              </Button>
            </div>
          </div>
          <Text as="p" size="2" color="gray" className="lab-note" aria-live="polite">
            {picks.length === 0
              ? `None are on, so replays will use all ${ALL.length}.`
              : picks.length === 1
                ? 'Every team that goes out will get this one.'
                : 'Replays shuffle the ones that are on.'}
          </Text>
          <ul className="lab-list">
            {GAGS.map((gag) => {
              const on = picks.includes(gag.id)
              return (
                <li key={gag.id} className="lab-gag" data-on={on} data-playing={fx === gag.id}>
                  <button className="lab-gag-play" onClick={() => play(gag.id)}>
                    <PlayIcon aria-hidden />
                    <span>
                      <span className="lab-gag-name">{gag.name}</span>
                      <span className="lab-gag-blurb">{gag.blurb}</span>
                    </span>
                  </button>
                  {/* The whole end of the card flips the switch, not only the switch itself. */}
                  <label className="lab-gag-switch">
                    <Switch size="3" checked={on} onCheckedChange={() => toggle(gag.id)} aria-label={`${gag.name} in your replays`} />
                    <span aria-hidden>{on ? 'On' : 'Off'}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </section>

        <Text as="p" size="1" color="gray" align="center" className="lab-foot">
          Your picks are saved on this device.
        </Text>
      </div>
    </div>
  )
}
