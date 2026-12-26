import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion, useMotionValue, useReducedMotion } from 'motion/react'
import { Button, Heading, IconButton, Text, Tooltip } from '@radix-ui/themes'
import {
  ChevronLeftIcon,
  PauseIcon,
  PlayIcon,
  ReloadIcon,
  TrackNextIcon,
  TrackPreviousIcon,
} from '@radix-ui/react-icons'
import { headUrl, seasonByNumber, teamsBySeason, thumbUrl, type Team } from '../data'
import { useSystemAppearance } from '../lib/appearance'
import { GlobeScene, palettes } from './globe'
import { replays, type ReplayData } from './data'
import { RowView, type Fx, type Row } from './Row'
import { dealGags, gagOf } from './gags'
import { readPicks } from './picks'
import './replay.css'

// 'break' reshuffles the board to the order at the break in a leg that is still running.
// 'caught' is where a replay of a season under way stops: the last episode seen.
type BeatKind = 'intro' | 'travel' | 'board' | 'out' | 'saved' | 'rest' | 'finish' | 'break' | 'caught'
/** How much of the race to show, for a season that is still being watched. */
export type Cut = {
  /** The last episode seen. */
  ep: number
  /** Legs finished by the end of that episode. */
  legs: number
  /** The order at the break, when that episode ends partway through the next leg. */
  mid: string[] | null
}
/** `fly` is [seconds already flown when the beat starts, length of the whole flight]. */
/** `at` pins the globe to a stop when the beat's leg has no stop of its own yet. */
type Beat = { leg: number; kind: BeatKind; dur: number; fly?: [number, number]; at?: number }
/** How long the standings take to reshuffle, and how long they then hold still. */
const MOVE = 2.6
const HOLD = 0.9
/** Share of the flight that plays before the standings start to move. */
const LEAD = 0.45

/** How long one row takes to rise into place at the first pit stop. Matches the entrance in fx.css. */
const RISE = 0.75
const RAD = Math.PI / 180

function angleBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const s =
    Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((a.lon - b.lon) * RAD)
  return Math.acos(Math.min(1, Math.max(-1, s)))
}

function buildModel(data: ReplayData, teams: Team[], cut?: Cut) {
  // A fresh deal every time a replay opens, so no two viewings go the same way.
  /** Legs in the whole race, and legs this replay plays. Later legs are never read. */
  const total = data.legs.length
  const shown = cut ? Math.min(cut.legs, total) : total
  const played = data.legs.slice(0, shown)
  const mid = cut && shown < total ? cut.mid : null
  const stops = [data.start, ...played.map((l) => l.to)]
  const beats: Beat[] = [{ leg: 0, kind: 'intro', dur: Infinity }]
  /** For each leg, the beat where its result has fully played out. */
  const settled = [0]
  /** For each leg, the beat where the teams set off. */
  const first = [0]
  // Keyed by leg and team: a team brought back can be eliminated a second time.
  const fxOf = new Map<string, Fx>()
  const deck = dealGags(played.reduce((n, leg) => n + leg.out.length, 0), readPicks())
  let gags = 0
  /** Deals a gag to each team going out, and gives the beat room for the longest of them. */
  const outBeat = (k: number, out: string[]): Beat => {
    for (const id of out) fxOf.set(`${k}:${id}`, deck[gags++])
    return { leg: k, kind: 'out', dur: Math.max(...out.map((id) => gagOf(fxOf.get(`${k}:${id}`)!).dur)) }
  }
  played.forEach((leg, i) => {
    const k = i + 1
    const angle = angleBetween(stops[i], stops[k])
    first[k] = beats.length
    // The standings start to reshuffle while the globe is still in flight, so a slow, readable
    // reshuffle does not make the leg longer.
    const flight = angle < 0.004 ? 1.2 : 1.7 + 1.5 * Math.min(1, angle / 1.4)
    beats.push({ leg: k, kind: 'travel', dur: flight * LEAD, fly: [0, flight] })
    beats.push({ leg: k, kind: 'board', dur: MOVE + HOLD, fly: [flight * LEAD, flight] })
    if (!cut && k === total) {
      // A few finales start with four teams and cut one on the way to the finish line.
      if (leg.out.length) beats.push(outBeat(k, leg.out))
      settled[k] = beats.length
      beats.push({ leg: k, kind: 'finish', dur: Infinity })
      return
    }
    if (leg.out.length) beats.push(outBeat(k, leg.out))
    else if (leg.saved.length) beats.push({ leg: k, kind: 'saved', dur: 2.2 })
    settled[k] = beats.length
    // The last leg seen settles on the closing beat, unless a break in the next leg follows it.
    if (cut && k === shown && !mid) beats.push({ leg: k, kind: 'caught', dur: Infinity })
    else beats.push({ leg: k, kind: 'rest', dur: 0.5 })
  })
  if (cut && mid) {
    first[shown + 1] = beats.length
    beats.push({ leg: shown + 1, kind: 'break', dur: MOVE + HOLD, at: shown })
    settled[shown + 1] = beats.length
    beats.push({ leg: shown + 1, kind: 'caught', dur: Infinity, at: shown })
  } else if (cut && shown === 0) {
    beats[0] = { leg: 0, kind: 'caught', dur: Infinity }
  }
  const byId = new Map(teams.map((t) => [t.id, t]))
  const startOrder = [...teams].sort((a, b) => a.name.localeCompare(b.name)).map((t) => t.id)
  return { total, shown, mid, cut, stops, beats, settled, first, fxOf, byId, startOrder }
}
type Model = ReturnType<typeof buildModel>

/** Where the globe's playhead sits `elapsed` seconds into a beat. */
function headOf(beat: Beat, elapsed: number) {
  return beat.fly ? beat.leg - 1 + Math.min(1, (beat.fly[0] + elapsed) / beat.fly[1]) : (beat.at ?? beat.leg)
}

function boardAt(model: Model, data: ReplayData, beat: Beat) {
  const { leg: k, kind } = beat
  const legs = data.legs
  /** True while the board shows the order at the break in a leg that has not finished. */
  const atBreak = !!model.mid && k === model.shown + 1
  /** The order a leg is ranked by: its check-in order, or the order at the break. */
  const orderOf = (n: number) => (atBreak && n === k ? model.mid! : legs[n - 1].order)
  const settledKind = kind === 'rest' || kind === 'finish' || (kind === 'caught' && !atBreak)
  const after = (n: number) => legs[n - 1].order.filter((id) => !legs[n - 1].out.includes(id))
  /** The field as it sets off on leg n: the survivors of the leg before, less anyone who left, plus anyone brought back. */
  const lineup = (n: number) => {
    if (n === 1) return model.startOrder
    const leg = legs[n - 1]
    return [...after(n - 1).filter((id) => !leg.left?.includes(id)), ...(leg.back ?? [])]
  }
  const delta = (n: number, id: string) => {
    if (n < 2 || legs[n - 1].back?.includes(id)) return null
    return lineup(n).indexOf(id) - orderOf(n).indexOf(id)
  }

  // Teams no longer racing. One brought back later drops off this list again.
  const shown = kind === 'intro' ? 0 : k
  let outs: { id: string; leg: number }[] = []
  legs.forEach((l, i) => {
    if (i + 1 > shown) return
    outs = outs.filter((o) => !l.back?.includes(o.id))
    for (const id of l.left ?? []) outs.push({ id, leg: i + 1 })
    if (i + 1 < k || settledKind) for (const id of l.out) outs.push({ id, leg: i + 1 })
  })

  let ids: string[]
  let ranked = true
  let from = k
  if (kind === 'intro' || k === 0 || (kind === 'travel' && k === 1)) {
    // Nobody is on the board until the first pit stop, where the teams arrive in the order they checked in.
    ids = []
    ranked = false
  } else if (kind === 'travel') {
    ids = lineup(k)
    from = k - 1
  } else if (settledKind) ids = after(k)
  else ids = orderOf(k)

  // During the board beat each row travels from where it stood before the leg. At the first pit stop
  // there is no "before": the rows make an entrance instead.
  const before = (kind === 'board' && k > 1) || kind === 'break' ? lineup(k) : null

  const rows: Row[] = ids.map((id, i) => ({
    id,
    from: before ? before.indexOf(id) : null,
    place: ranked ? i + 1 : null,
    // A team rejoining the race carries no movement from the leg it went out on.
    delta: ranked && orderOf(from).includes(id) && !(kind === 'travel' && legs[k - 1].back?.includes(id)) ? delta(from, id) : null,
    status:
      kind === 'out' && legs[k - 1].out.includes(id)
        ? 'out'
        : kind === 'saved' && legs[k - 1].saved.includes(id)
          ? 'saved'
          : 'in',
  }))
  return { rows, outs }
}

function captionAt(model: Model, data: ReplayData, beat: Beat, n: number) {
  const { leg: k, kind } = beat
  const names = (ids: string[]) => ids.map((id) => model.byId.get(id)?.name ?? id).join(' and ')
  if (kind === 'intro')
    return {
      eyebrow: `Season ${n} · ${model.total} legs`,
      title: 'The starting line',
      sub: `${data.start.place}, ${data.start.country}`,
    }
  const cut = model.cut
  if (cut && model.mid && k === model.shown + 1) {
    // A leg shown over two episodes, with only the first one seen: no pit stop to name yet.
    const title = `The break in leg ${k}`
    return kind === 'break'
      ? { eyebrow: `Leg ${k} of ${model.total} · Still running`, title, sub: `The order when episode ${cut.ep} ends. Nobody has checked in yet` }
      : { eyebrow: `Caught up · Episode ${cut.ep}`, title, sub: `${model.mid.length} teams still racing. The leg finishes next episode` }
  }
  const leg = data.legs[k - 1]
  const eyebrow =
    kind === 'finish' ? 'Finish line' : kind === 'caught' && cut ? `Caught up · Episode ${cut.ep}` : `Leg ${k} of ${model.total}`
  const title = leg.to.place
  let sub = leg.to.country
  // A leg where the field changed before the start (teams gone, teams brought back) says so while it plays.
  const changes = [
    leg.left?.length ? `${leg.left.length} ${leg.left.length === 1 ? 'team has' : 'teams have'} left the race` : '',
    leg.back?.length ? `${names(leg.back)} return` : '',
  ].filter(Boolean)
  if (kind === 'travel') sub = changes.length ? changes.join(' · ') : `On the way to ${leg.to.country}`
  else if (kind === 'board')
    sub = changes.length ? changes.join(' · ') : `${leg.to.country} · ${names([leg.order[0]])} check in first`
  else if (kind === 'out' || ((kind === 'rest' || kind === 'caught') && leg.out.length))
    sub = `${names(leg.out)} have been eliminated`
  else if (kind === 'saved' || ((kind === 'rest' || kind === 'caught') && leg.saved.length))
    sub = `Non-elimination leg. ${names(leg.saved)} keep racing`
  else if (kind === 'caught') sub = `${leg.to.country} · ${leg.order.length} teams still racing`
  else if (kind === 'finish') sub = `${leg.to.country} · ${names([leg.order[0]])} win the race`
  return { eyebrow, title, sub }
}

export default function Replay({ n, onClose, cut }: { n: number; onClose: () => void; cut?: Cut }) {
  const season = seasonByNumber.get(n)!
  const data = replays[String(n)]
  const teams = teamsBySeason[String(n)]
  const model = useMemo(() => buildModel(data, teams, cut), [data, teams, cut])
  const appearance = useSystemAppearance()
  const calm = !!useReducedMotion()

  const [beatIndex, setBeatIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [noGlobe, setNoGlobe] = useState(false)
  const beat = model.beats[beatIndex]

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const upperRef = useRef<HTMLDivElement>(null)
  const scene = useRef<GlobeScene | null>(null)
  const elapsed = useRef(0)
  /** Progress of the standings reshuffle in the current board beat, 0 to 1. */
  const shuffle = useMotionValue(0)
  /** The beat that progress belongs to. Rows of any other beat ignore it, so winding it back to 0 moves nothing. */
  const shuffleBeat = useRef(0)
  const index = useRef(0)
  index.current = beatIndex

  // The globe.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let s: GlobeScene
    try {
      s = new GlobeScene(canvas, model.stops, palettes[appearance], { calm })
    } catch {
      setNoGlobe(true)
      return
    }
    scene.current = s
    return () => {
      scene.current = null
      s.dispose()
    }
    // The palette follows the device in its own effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, calm])

  useEffect(() => {
    scene.current?.setPalette(palettes[appearance])
  }, [appearance])

  // Tell the globe which part of the screen it owns. That area grows as teams leave the board.
  useLayoutEffect(() => {
    const root = rootRef.current
    const upper = upperRef.current
    if (!root || !upper) return
    const measure = () => {
      const r = root.getBoundingClientRect()
      const u = upper.getBoundingClientRect()
      const bottom = u.bottom - r.top
      const top = Math.max(0, u.top - r.top)
      const size = Math.min(u.width * 0.94, (bottom - top) * 0.98)
      scene.current?.setFrame(u.left - r.left + u.width / 2, top + (bottom - top) * 0.58, size)
      root.style.setProperty('--cut', `${Math.round(bottom + 4)}px`)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(upper)
    ro.observe(root)
    return () => ro.disconnect()
  }, [noGlobe])

  // Keep the globe in step with the current beat.
  useEffect(() => {
    const s = scene.current
    if (!s) return
    s.setMode(beat.kind === 'intro' ? 'intro' : beat.kind === 'finish' ? 'finish' : 'race')
    s.setPlayhead(headOf(beat, elapsed.current))
  }, [beat])

  // The clock. It only runs while playing, so pausing freezes the flight mid-air.
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - last) / 1000) * speed
      last = now
      const b = model.beats[index.current]
      elapsed.current += dt
      if (b.fly) scene.current?.setPlayhead(headOf(b, elapsed.current))
      if (b.kind === 'board' || b.kind === 'break') shuffle.set(Math.min(1, elapsed.current / MOVE))
      if (elapsed.current >= b.dur) {
        elapsed.current = 0
        index.current += 1
        shuffleBeat.current = index.current
        shuffle.set(0)
        setBeatIndex(index.current)
        if (model.beats[index.current].dur === Infinity) setPlaying(false)
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, model, shuffle])

  const jump = useCallback((to: number, play?: boolean) => {
    elapsed.current = 0
    index.current = to
    shuffleBeat.current = to
    shuffle.set(0)
    setBeatIndex(to)
    if (play !== undefined) setPlaying(play)
  }, [shuffle])

  const atEnd = beat.kind === 'finish'
  /** The replay has run as far as it goes: the finish line, or the last episode seen. */
  const stopped = atEnd || beat.kind === 'caught'
  const toggle = useCallback(() => {
    const b = model.beats[index.current]
    if (b.kind === 'finish' || b.kind === 'caught') jump(1, true)
    else if (b.kind === 'intro') jump(1, true)
    else setPlaying((p) => !p)
  }, [jump, model])
  const prev = useCallback(() => {
    const b = model.beats[index.current]
    if (b.leg > 0) jump(model.settled[b.leg - 1], b.leg - 1 === 0 ? false : undefined)
  }, [jump, model])
  const next = useCallback(() => {
    const b = model.beats[index.current]
    if (b.kind === 'finish' || b.kind === 'caught') return
    const leg = b.kind === 'rest' || b.kind === 'intro' ? b.leg + 1 : b.leg
    const to = model.settled[leg] ?? model.beats.length - 1
    jump(to, model.beats[to].dur === Infinity ? false : undefined)
  }, [jump, model])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        e.preventDefault()
        toggle()
      } else if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') prev()
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, next, prev, onClose])

  const { rows, outs } = useMemo(() => boardAt(model, data, beat), [model, data, beat])
  const caption = captionAt(model, data, beat, n)
  const winner = atEnd ? model.byId.get(data.legs[model.total - 1].order[0]) : undefined

  // Rows keep one height for the whole race. It is sized so the full field fits under the globe.
  const [pitch, setPitch] = useState(34)
  useLayoutEffect(() => {
    const fit = () => {
      const h = rootRef.current?.clientHeight ?? window.innerHeight
      setPitch(Math.max(27, Math.min(38, Math.floor((h * 0.45) / teams.length))))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [teams.length])

  const atBreak = !!model.mid && beat.leg === model.shown + 1
  const settledBeat = beat.kind === 'rest' || beat.kind === 'finish' || (beat.kind === 'caught' && !atBreak)
  const doneLeg = settledBeat ? beat.leg : beat.leg - 1
  const liveLeg = settledBeat || beat.kind === 'intro' ? 0 : beat.leg
  /** The last leg the timeline can play: a leg at its break counts, later legs stay locked. */
  const lastLeg = model.shown + (model.mid ? 1 : 0)
  /** At the first pit stop the rows rise into place one after another, the leader first. */
  const arriving = beat.kind === 'board' && beat.leg === 1
  /** Before that, the board's space shows who is racing, in no order at all. */
  const waiting = rows.length === 0
  const style = {
    '--pitch': `${pitch}px`,
    '--speed': speed,
    '--beat': `${beat.dur}s`,
    // Spaced so the last team has landed by the time the reshuffle would have ended.
    '--stagger': `${Math.min(0.2, (MOVE - RISE) / Math.max(1, teams.length - 1)).toFixed(3)}s`,
  } as CSSProperties

  return (
    <div className="rp" ref={rootRef} style={style} data-paused={!playing} data-kind={beat.kind}>
      {!noGlobe && <canvas ref={canvasRef} className="rp-canvas" aria-hidden />}

      <div className="rp-col">
        <div className="rp-upper" ref={upperRef}>
          <header className="rp-bar">
            <Button variant="ghost" color="gray" size="2" onClick={onClose} className="back">
              <ChevronLeftIcon />
              {cut ? 'Standings' : 'Results'}
            </Button>
            <div className="season-title">
              <Heading as="h1" size="3" weight="bold">
                Season {n}
              </Heading>
              <Text size="1" color="gray">
                {cut ? `Replay through episode ${cut.ep}` : 'Race replay'}
              </Text>
            </div>
            <Tooltip content="Playback speed">
              <Button
                variant="soft"
                color="gray"
                size="1"
                className="rp-speed"
                aria-label={`Playback speed ${speed}×. Tap to change.`}
                onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))}
              >
                {speed}×
              </Button>
            </Tooltip>
          </header>

          <div className="rp-caption" aria-live="polite">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`${beat.leg}-${beat.kind === 'finish' || beat.kind === 'caught'}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35 }}
              >
                <Text as="div" size="1" weight="bold" className="rp-eyebrow">
                  {caption.eyebrow}
                </Text>
                <Heading as="h2" size="6" className="rp-place">
                  {caption.title}
                </Heading>
              </motion.div>
            </AnimatePresence>
            {/* Keyed, so each new line fades in on its own the moment the news lands. */}
            <Text as="div" size="2" className="rp-sub" key={caption.sub}>
              {caption.sub}
            </Text>
          </div>

          <AnimatePresence>
            {atEnd && winner && (
              <motion.div
                className="rp-winner"
                initial={{ opacity: 0, y: 24, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 220, damping: 20, delay: 0.25 }}
              >
                <div className="rp-heads">
                  {Array.from({ length: season.winner.heads }, (_, i) => (
                    <img key={i} src={headUrl(winner.id, i + 1)} alt="" width={56} height={56} draggable={false} />
                  ))}
                </div>
                <div>
                  <Text as="div" size="1" weight="bold" className="rp-eyebrow">
                    Winners
                  </Text>
                  <Heading as="h3" size="5">
                    {winner.name}
                  </Heading>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="rp-boardwrap">
          <ol className="rp-board" style={{ height: (waiting ? teams.length : rows.length) * pitch }} aria-label="Standings">
            <AnimatePresence initial={false}>
              {rows.map((r, i) => (
                <RowView
                  key={r.id}
                  row={r}
                  index={i}
                  pitch={pitch}
                  shuffle={shuffle}
                  beat={beatIndex}
                  shuffleBeat={shuffleBeat}
                  lag={rows.length > 1 ? i / (rows.length - 1) : 0}
                  team={model.byId.get(r.id)!}
                  fx={model.fxOf.get(`${beat.leg}:${r.id}`)}
                  gold={atEnd && r.place === 1}
                  enter={arriving ? 'rise' : undefined}
                />
              ))}
            </AnimatePresence>
          </ol>
          <AnimatePresence initial={false}>
            {waiting && (
              <motion.div
                className="rp-field"
                aria-label={`${teams.length} teams at the starting line`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.3 } }}
              >
                <Text as="div" size="1" color="gray" className="rp-field-label">
                  {teams.length} teams
                </Text>
                <div className="rp-field-faces">
                  {model.startOrder.map((id) => (
                    <img key={id} src={thumbUrl(id)} alt={model.byId.get(id)?.name ?? ''} draggable={false} />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="rp-outs" data-empty={outs.length === 0} aria-label="Eliminated teams">
          <Text size="1" color="gray" className="rp-outs-label">
            Out
          </Text>
          <AnimatePresence initial={false}>
            {outs.map((o) => (
              <motion.span
                key={o.id}
                className="rp-out"
                title={`${model.byId.get(o.id)?.name}, out in leg ${o.leg}`}
                initial={{ opacity: 0, scale: 0.3, y: -14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.5 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              >
                <img src={thumbUrl(o.id)} alt={model.byId.get(o.id)?.name ?? ''} draggable={false} />
              </motion.span>
            ))}
          </AnimatePresence>
        </div>

        <div className="rp-controls">
          <div className="rp-legs" role="group" aria-label="Legs">
            {data.legs.map((l) =>
              l.n > lastLeg ? (
                // Legs past the last episode seen: no name, no way in.
                <button key={l.n} className="rp-leg" data-state="locked" disabled aria-label={`Leg ${l.n}, not seen yet`}>
                  <span />
                </button>
              ) : (
                <button
                  key={l.n}
                  className="rp-leg"
                  data-state={l.n <= doneLeg ? 'done' : l.n === liveLeg ? 'live' : 'todo'}
                  aria-label={l.n > model.shown ? `Play the first part of leg ${l.n}` : `Play leg ${l.n}, ${l.to.place}`}
                  onClick={() => jump(model.first[l.n], true)}
                >
                  <span />
                </button>
              ),
            )}
          </div>
          <div className="rp-buttons">
            <Text size="1" color="gray" className="rp-count">
              {beat.leg === 0 ? 'Start' : `Leg ${beat.leg} of ${model.total}`}
            </Text>
            <IconButton
              variant="ghost"
              color="gray"
              size="3"
              radius="full"
              aria-label="Previous leg"
              disabled={beat.leg === 0}
              onClick={prev}
            >
              <TrackPreviousIcon width={18} height={18} />
            </IconButton>
            <IconButton
              size="4"
              radius="full"
              className="rp-play"
              aria-label={stopped ? 'Watch again' : playing ? 'Pause' : 'Play'}
              onClick={toggle}
            >
              {stopped ? (
                <ReloadIcon width={20} height={20} />
              ) : playing ? (
                <PauseIcon width={22} height={22} />
              ) : (
                <PlayIcon width={22} height={22} />
              )}
            </IconButton>
            <IconButton
              variant="ghost"
              color="gray"
              size="3"
              radius="full"
              aria-label="Skip to the end of this leg"
              disabled={stopped}
              onClick={next}
            >
              <TrackNextIcon width={18} height={18} />
            </IconButton>
            <span className="rp-count" />
          </div>
        </div>
      </div>

      {atEnd && !calm && <Confetti />}
    </div>
  )
}

const CONFETTI = ['var(--indigo-9)', 'var(--amber-9)', 'var(--crimson-9)', 'var(--cyan-9)', 'var(--grass-9)', 'var(--violet-9)']

function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 44 }, (_, i) => {
        // A fixed scatter, so the pieces do not jump if the screen re-renders.
        const r = (k: number) => {
          const x = Math.sin((i + 1) * 12.9898 * k) * 43758.5453
          return x - Math.floor(x)
        }
        return {
          left: `${r(1) * 100}%`,
          delay: `${r(2) * 1.6}s`,
          dur: `${2.6 + r(3) * 2.2}s`,
          drift: `${(r(4) - 0.5) * 120}px`,
          turn: `${(r(5) - 0.5) * 900}deg`,
          color: CONFETTI[i % CONFETTI.length],
          wide: r(6) > 0.5,
        }
      }),
    [],
  )
  return (
    <div className="rp-confetti" aria-hidden>
      {bits.map((b, i) => (
        <i
          key={i}
          data-wide={b.wide}
          style={
            {
              left: b.left,
              background: b.color,
              animationDelay: b.delay,
              animationDuration: b.dur,
              '--drift': b.drift,
              '--turn': b.turn,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}
