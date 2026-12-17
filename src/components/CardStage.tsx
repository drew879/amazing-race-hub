import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { animate, useMotionValue, useReducedMotion, type AnimationPlaybackControls } from 'motion/react'
import type { Team } from '../data'
import { TeamCard } from './TeamCard'
import type { CardInfo } from '../data/episodes'

export type StageMode = 'stack' | 'focus'
export type StageHandle = {
  /** Bring a team to the front, keeping the current view. */
  jump: (index: number) => void
  step: (by: number) => void
  setMode: (mode: StageMode) => void
}

type Props = {
  teams: Team[]
  /** Carousel: the last card sits next to the first. */
  loop: boolean
  /** Badge and result line per team id. Leave it out to show the teams with no results. */
  info?: ReadonlyMap<string, CardInfo>
  onActive: (index: number) => void
  onMode: (mode: StageMode) => void
}

const mod = (n: number, m: number) => ((n % m) + m) % m
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const SPRING = { type: 'spring', stiffness: 210, damping: 28, mass: 1 } as const
/** How quickly the trail of cards bunches up toward the back. */
const TRAIL = 0.8
const stackScale = (w: number, cw: number) => clamp((w * 0.58) / cw, 0.4, 0.62)
const ZOOM_SPRING = { type: 'spring', stiffness: 260, damping: 30, mass: 1 } as const
/** A short swipe on a full card pages straight to its neighbour, with this quicker spring. */
const PAGE_SPRING = { type: 'spring', stiffness: 320, damping: 34, mass: 1 } as const
/** Gap between full cards in the pager, in pixels. */
const PAGE_GAP = 12
/** A swipe shorter than this is a tap that wobbled. */
const PAGE_MIN = 18

export const CardStage = forwardRef<StageHandle, Props>(function CardStage(
  { teams, loop, info, onActive, onMode },
  ref,
) {
  const N = teams.length
  const reduced = useReducedMotion()
  const stageRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])
  const shadeRefs = useRef<(HTMLDivElement | null)[]>([])
  const tagRefs = useRef<(HTMLElement | null)[]>([])
  const size = useRef({ w: 390, h: 600, cw: 366, ch: 584 })
  const [dims, setDims] = useState({ cw: 366, ch: 584 })
  const [mode, setModeState] = useState<StageMode>('stack')
  const modeRef = useRef<StageMode>('stack')

  /** Which card is in front, as a running number. Whole numbers are cards; it keeps counting past the ends on a carousel. */
  const pos = useMotionValue(-1.6)
  /** 0 = the floating stack, 1 = one card filling the page. */
  const zoom = useMotionValue(0)
  const anims = useRef<{ pos?: AnimationPlaybackControls; zoom?: AnimationPlaybackControls }>({})

  // How far a card sits from the front. On a carousel most of the ring trails off to the right.
  const offset = useCallback(
    (i: number, p: number) => {
      if (!loop) return i - p
      const behind = Math.min(2.5, N / 2)
      return mod(i - p + behind, N) - behind
    },
    [loop, N],
  )

  const paint = useCallback(() => {
    const { w, cw } = size.current
    const p = pos.get()
    const z = zoom.get()
    const { h } = size.current
    const s0 = stackScale(w, cw)
    for (let i = 0; i < N; i++) {
      const el = cardRefs.current[i]
      if (!el) continue
      const d = offset(i, p)
      const ad = Math.abs(d)
      // Stack: the front card sits low and left; the rest trail away up and to the right,
      // each one smaller and closer to the last, like sheets pulled apart.
      let sx: number, sy: number, sScale: number, sOpacity: number
      if (d >= 0) {
        const t = (1 - Math.pow(TRAIL, d)) / (1 - TRAIL)
        sx = -w * 0.12 + w * 0.27 * t
        sy = h * 0.12 - h * 0.145 * t
        sScale = s0 * Math.pow(0.87, d)
        sOpacity = clamp(1 - (d - 4.3) * 1.2, 0, 1)
      } else {
        // Cards that have passed the front slide off to the lower left.
        sx = -w * 0.12 + w * 0.95 * d
        sy = h * 0.12 - h * 0.1 * d
        sScale = s0 * (1 - d * 0.12)
        sOpacity = clamp(1 + (d + 0.35) * 1.6, 0, 1)
      }
      // Focus: a flat pager, one card per page.
      const x = lerp(sx, d * (w + PAGE_GAP), z)
      const y = lerp(sy, 0, z)
      const rot = lerp(-19, 0, z)
      const scale = lerp(sScale, 1, z)
      const opacity = lerp(sOpacity, ad > 1.5 ? 0 : 1, z)
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotateY(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`
      el.style.opacity = opacity.toFixed(3)
      el.style.visibility = opacity < 0.01 ? 'hidden' : 'visible'
      el.style.zIndex = String(1000 - Math.round(d * 10))
      const shade = shadeRefs.current[i]
      if (shade) shade.style.opacity = (clamp(Math.max(d, 0) * 0.09, 0, 0.4) * (1 - z)).toFixed(3)
      const tag = tagRefs.current[i]
      if (tag) tag.style.opacity = (clamp(d * 1.6 - 0.3, 0, 1) * (1 - z)).toFixed(3)
    }
  }, [N, offset, pos, zoom])

  // Repaint at most once a frame, whichever value moved.
  useEffect(() => {
    let frame = 0
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        paint()
      })
    }
    const stopA = pos.on('change', schedule)
    const stopB = zoom.on('change', schedule)
    return () => {
      stopA()
      stopB()
      cancelAnimationFrame(frame)
    }
  }, [paint, pos, zoom])

  useLayoutEffect(() => {
    const stage = stageRef.current!
    const measure = () => {
      const w = stage.clientWidth
      const h = stage.clientHeight
      const cw = Math.min(w - 24, 440)
      const ch = Math.max(320, h - 20)
      size.current = { w, h, cw, ch }
      setDims({ cw, ch })
      paint()
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [paint])

  const active = useRef(-1)
  useEffect(() => {
    const report = (p: number) => {
      const i = loop ? mod(Math.round(p), N) : clamp(Math.round(p), 0, N - 1)
      if (i !== active.current) {
        active.current = i
        onActive(i)
      }
    }
    report(0)
    return pos.on('change', report)
  }, [pos, loop, N, onActive])

  const moveTo = useCallback(
    (target: number, velocity = 0, spring: typeof SPRING | typeof PAGE_SPRING = SPRING) => {
      anims.current.pos?.stop()
      anims.current.pos = reduced
        ? animate(pos, target, { duration: 0.01 })
        : animate(pos, target, { ...spring, velocity })
    },
    [pos, reduced],
  )

  const setMode = useCallback(
    (next: StageMode) => {
      modeRef.current = next
      setModeState(next)
      onMode(next)
      anims.current.zoom?.stop()
      const to = next === 'focus' ? 1 : 0
      anims.current.zoom = reduced ? animate(zoom, to, { duration: 0.01 }) : animate(zoom, to, ZOOM_SPRING)
    },
    [zoom, onMode, reduced],
  )

  /** The copy of card `index` nearest to where the carousel is now. */
  const nearest = useCallback(
    (index: number) => {
      const p = pos.get()
      if (!loop) return clamp(index, 0, N - 1)
      let delta = mod(index - p, N)
      if (delta > N / 2) delta -= N
      return Math.round(p + delta)
    },
    [pos, loop, N],
  )

  const travel = useCallback(
    (target: number) => {
      if (modeRef.current === 'focus' && !reduced && Math.round(pos.get()) !== target) {
        // Pull back, glide to the new card, push in again.
        anims.current.zoom?.stop()
        anims.current.zoom = animate(zoom, [zoom.get(), 0.42, 1], { duration: 0.72, times: [0, 0.4, 1], ease: [0.3, 0, 0.2, 1] })
        anims.current.pos?.stop()
        anims.current.pos = animate(pos, target, { duration: 0.6, ease: [0.4, 0, 0.2, 1] })
      } else moveTo(target)
    },
    [pos, zoom, moveTo, reduced],
  )

  useImperativeHandle(
    ref,
    () => ({
      jump: (index) => travel(nearest(index)),
      step: (by) => {
        const target = Math.round(pos.get()) + by
        travel(loop ? target : clamp(target, 0, N - 1))
      },
      setMode,
    }),
    [travel, nearest, setMode, pos, loop, N],
  )

  // Entrance: the stack glides in from the left and settles on the first card.
  useEffect(() => {
    pos.set(reduced ? 0 : -1.6)
    zoom.set(0)
    paint()
    const t = setTimeout(() => moveTo(0), 60)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams])

  // ---- Touch and mouse ----
  const drag = useRef<{
    id: number
    x: number
    y: number
    p0: number
    /** The card that was in front when the finger went down. */
    home: number
    moved: boolean
    startMode: StageMode
    /** True while a swipe on a full card is still short enough to mean "the next team". */
    paging: boolean
    samples: { t: number; x: number }[]
    target: HTMLElement | null
  } | null>(null)

  const perCard = () => {
    // Finger travel that moves the stack along by one card.
    return size.current.w * 0.42
  }
  // A swipe on a full card longer than this opens the stack, for moving several teams at once.
  const longSwipe = () => Math.min(size.current.w * 0.5, 230)
  const stretch = (p: number) => {
    // Stretch a little past either end, then spring back.
    if (loop) return p
    if (p < 0) return -Math.pow(-p, 0.7) * 0.35
    if (p > N - 1) return N - 1 + Math.pow(p - (N - 1), 0.7) * 0.35
    return p
  }
  const swipeSpeed = (samples: { t: number; x: number }[]) => {
    const first = samples[0]
    const last = samples[samples.length - 1]
    return ((last.x - first.x) / Math.max(1, last.t - first.t)) * 1000 // px per second
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    anims.current.pos?.stop()
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      p0: pos.get(),
      home: Math.round(pos.get()),
      moved: false,
      startMode: modeRef.current,
      paging: false,
      samples: [{ t: e.timeStamp, x: e.clientX }],
      target: e.target as HTMLElement,
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const g = drag.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.moved) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
      g.moved = true
      stageRef.current?.setPointerCapture(e.pointerId)
      // A swipe on a full card starts out as a page turn: the card follows the finger.
      g.paging = modeRef.current === 'focus'
    }
    g.samples.push({ t: e.timeStamp, x: e.clientX })
    if (g.samples.length > 6) g.samples.shift()
    if (g.paging) {
      if (Math.abs(dx) <= longSwipe()) {
        pos.set(stretch(g.p0 - dx / (size.current.w + PAGE_GAP)))
        return
      }
      // A long swipe pulls back to the stack, and the drag carries on from where it is.
      g.paging = false
      g.x = e.clientX
      g.p0 = pos.get()
      setMode('stack')
      return
    }
    pos.set(stretch(g.p0 - dx / perCard()))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const g = drag.current
    if (!g || g.id !== e.pointerId) return
    drag.current = null
    if (g.moved && g.paging) {
      // A short swipe on a full card: straight to the neighbour, unless it was flicked back.
      const dx = e.clientX - g.x
      const v = swipeSpeed(g.samples)
      const base = g.home
      const flickedBack = v * dx < 0 && Math.abs(v) > 250
      let target = Math.abs(dx) > PAGE_MIN && !flickedBack ? base + (dx < 0 ? 1 : -1) : base
      if (!loop) target = clamp(target, 0, N - 1)
      moveTo(target, -v / (size.current.w + PAGE_GAP), PAGE_SPRING)
      return
    }
    if (g.moved) {
      const v = swipeSpeed(g.samples)
      const vCards = -v / perCard()
      let target = Math.round(pos.get() + vCards * 0.22)
      // A swipe that began on a full card always moves at least one card.
      if (g.startMode === 'focus' && target === g.home) target = g.home + (pos.get() > g.home ? 1 : -1)
      if (!loop) target = clamp(target, 0, N - 1)
      moveTo(target, vCards)
      return
    }
    // A tap.
    const cardEl = g.target?.closest<HTMLElement>('[data-card]')
    if (modeRef.current === 'stack') {
      if (!cardEl) return
      const index = Number(cardEl.dataset.card)
      moveTo(nearest(index))
      setMode('focus')
    } else {
      const rect = stageRef.current!.getBoundingClientRect()
      const fx = (e.clientX - rect.left) / rect.width
      const current = Math.round(pos.get())
      if (fx < 0.2) travel(loop ? current - 1 : clamp(current - 1, 0, N - 1))
      else if (fx > 0.8) travel(loop ? current + 1 : clamp(current + 1, 0, N - 1))
    }
  }

  const onPointerCancel = () => {
    if (drag.current?.moved) moveTo(loop ? Math.round(pos.get()) : clamp(Math.round(pos.get()), 0, N - 1))
    drag.current = null
  }

  return (
    <div
      ref={stageRef}
      className="stage"
      data-mode={mode}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <div className="stage-3d">
        {teams.map((team, i) => (
          <div
            key={team.id}
            data-card={i}
            className="card-slot"
            ref={(el) => {
              cardRefs.current[i] = el
              tagRefs.current[i] = el?.querySelector<HTMLElement>('.card-tag') ?? null
            }}
            style={{ width: dims.cw, height: dims.ch, marginLeft: -dims.cw / 2, marginTop: -dims.ch / 2 }}
          >
            <div className="card-float" style={{ animationDelay: `${-(i * 0.83) % 5}s` }}>
              <TeamCard team={team} info={info?.get(team.id)} eager={i < 4} />
              <div
                className="card-shade"
                ref={(el) => {
                  shadeRefs.current[i] = el
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
})
