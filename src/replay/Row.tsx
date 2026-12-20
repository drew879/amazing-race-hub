import { memo, useEffect, useState, type CSSProperties } from 'react'
import { animate, motion, useMotionValue, type MotionValue } from 'motion/react'
import { TriangleDownIcon, TriangleUpIcon } from '@radix-ui/react-icons'
import { thumbUrl, type Team } from '../data'
import { gagMarkup, gagOf, type Fx } from './gags'
import './replay.css'
import './fx.css'

export type { Fx }

/** One row of the standings board, and every way a team can leave it. Shared by the replay and the gag lab. */
export type RowStatus = 'in' | 'out' | 'saved'
export type Row = { id: string; place: number | null; delta: number | null; status: RowStatus; from: number | null }

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/** Rows lower down the board start their move a little later, so the eye can follow each one. */
const STAGGER = 0.22

export const RowView = memo(function RowView(props: {
  row: Row
  team: Team
  fx?: Fx
  gold: boolean
  index: number
  pitch: number
  shuffle: MotionValue<number>
  /** This row's beat, and the beat the reshuffle progress currently belongs to. */
  beat: number
  shuffleBeat: { current: number }
  lag: number
  /** How the row arrives on the board, when it should make an entrance. */
  enter?: 'rise' | 'sides'
}) {
  const { row, team, fx, gold, index, pitch, shuffle, lag, beat, shuffleBeat, enter } = props
  const out = row.status === 'out'
  const from = row.from
  const y = useMotionValue((from ?? index) * pitch)
  // True once this row has reached its new slot, which ends its "climbing" or "dropping" look.
  const [arrived, setArrived] = useState(false)
  useEffect(() => {
    setArrived(false)
    if (from === null) {
      // Outside a reshuffle (a skip, a resize) the row simply springs to its slot.
      const move = animate(y, index * pitch, { type: 'spring', stiffness: 260, damping: 30 })
      return () => move.stop()
    }
    // During a reshuffle the replay clock moves the row, so pause and speed apply to it too.
    const place = (v: number) => {
      // Progress being wound back for the next beat is not this row's to follow.
      if (shuffleBeat.current !== beat) return
      const t = Math.min(1, Math.max(0, v * (1 + STAGGER) - lag * STAGGER))
      y.set((from + (index - from) * easeInOut(t)) * pitch)
      if (t >= 1) setArrived(true)
    }
    place(shuffle.get())
    return shuffle.on('change', place)
  }, [from, index, pitch, lag, shuffle, y, beat, shuffleBeat])
  const moved = from !== null && !arrived && row.delta ? (row.delta > 0 ? 'up' : 'down') : undefined
  const num = <span className="rp-num">{row.place ?? ''}</span>
  const thumb = <img className="rp-thumb" src={thumbUrl(team.id)} alt="" draggable={false} />
  const tag = out ? (
    <span className="rp-tag" data-tone="out">
      Eliminated
    </span>
  ) : row.status === 'saved' ? (
    <span className="rp-tag" data-tone="saved">
      Saved
    </span>
  ) : row.delta ? (
    <span className="rp-delta" data-dir={row.delta > 0 ? 'up' : 'down'}>
      {row.delta > 0 ? <TriangleUpIcon /> : <TriangleDownIcon />}
      {Math.abs(row.delta)}
    </span>
  ) : null
  const body = (
    <div className="rp-body">
      {num}
      {thumb}
      <span className="rp-name">{team.name}</span>
      {tag}
    </div>
  )
  return (
    <motion.li
      className="rp-row"
      style={
        {
          y,
          '--i': index,
          // A gag runs for its own length, even when two teams go out on the same beat.
          ...(out && fx ? { '--d': `calc(${gagOf(fx).dur}s / var(--speed))` } : {}),
        } as unknown as CSSProperties & { y: MotionValue<number> }
      }
      data-status={row.status}
      data-enter={enter}
      data-enter-v={enter === 'sides' ? index % 5 : undefined}
      data-move={moved}
      data-fx={out ? fx : undefined}
      data-gold={gold}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
    >
      {out && fx === 'sword' ? (
        <>
          <div className="rp-half rp-half-a">{body}</div>
          <div className="rp-half rp-half-b">{body}</div>
          <span className="rp-slash" aria-hidden />
          <Sword />
        </>
      ) : out && fx === 'anvil' ? (
        <>
          {body}
          <span className="rp-dust rp-dust-a" aria-hidden />
          <span className="rp-dust rp-dust-b" aria-hidden />
          <Anvil />
        </>
      ) : out && fx === 'smoke' ? (
        <>
          {body}
          <span className="rp-puffs" aria-hidden>
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} style={{ '--i': i } as CSSProperties} />
            ))}
          </span>
        </>
      ) : out && fx ? (
        gagMarkup(fx, body, { num, thumb, name: team.name, tag })
      ) : (
        body
      )}
    </motion.li>
  )
})

function Sword() {
  return (
    <svg className="rp-sword" viewBox="0 0 64 16" aria-hidden>
      <path d="M18 5.2 56 5.2 63.5 8 56 10.8 18 10.8Z" fill="#eef1f7" stroke="#7f879b" strokeWidth=".8" />
      <path d="M19 8H60" stroke="#aab2c5" strokeWidth=".7" />
      <rect x="14.5" y="1.2" width="3.6" height="13.6" rx="1.3" fill="#d9a23c" />
      <rect x="5" y="6" width="10" height="4" rx="1" fill="#6f4a2a" />
      <circle cx="4" cy="8" r="2.7" fill="#d9a23c" />
    </svg>
  )
}

function Anvil() {
  return (
    <svg className="rp-anvil" viewBox="0 0 64 42" aria-hidden>
      <path
        d="M3 9C10 7 16 6.5 22 6.5H61V13C54 13.5 48 16 46 21V27L54 33V39H14V33L22 27V21C18 16.500 10 13 3 9Z"
        fill="#4d5770"
        stroke="#232838"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M22 9.200H58" stroke="#97a2bb" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
