import type { CSSProperties, ReactNode } from 'react'

/** Every way a team can leave the board. */
export type Fx =
  | 'sword'
  | 'anvil'
  | 'smoke'
  | 'boulder'
  | 'monster'
  | 'blackhole'
  | 'fire'
  | 'tilt'
  | 'ufo'
  | 'ice'
  | 'balloons'
  | 'wreck'
  | 'shred'
  | 'trapdoor'
  | 'mosasaur'

export type Gag = {
  id: Fx
  name: string
  /** One line on what happens. */
  blurb: string
  /** Seconds the gag takes at normal speed. */
  dur: number
}

export const GAGS: Gag[] = [
  { id: 'sword', name: 'Sword', blurb: 'A blade slices the row corner to corner.', dur: 3 },
  { id: 'anvil', name: 'Anvil', blurb: 'An anvil lands on the row.', dur: 3 },
  { id: 'smoke', name: 'Puff of smoke', blurb: 'Gone in a small cloud.', dur: 3 },
  { id: 'boulder', name: 'Boulder', blurb: 'A boulder rolls through and flattens the row.', dur: 3.4 },
  { id: 'monster', name: 'Monster', blurb: 'A monster runs across and gobbles the row up.', dur: 3.8 },
  { id: 'blackhole', name: 'Black hole', blurb: 'A black hole opens in the middle and sucks the row in.', dur: 3.6 },
  { id: 'fire', name: 'Match', blurb: 'A match lights one corner, the fire spreads, and the row turns to ash.', dur: 4.8 },
  { id: 'tilt', name: 'Tilt', blurb: 'One end drops, everything slides off, then the row falls.', dur: 4.6 },
  { id: 'ufo', name: 'UFO', blurb: 'A flying saucer beams the row up and zips away.', dur: 4.2 },
  { id: 'ice', name: 'Deep freeze', blurb: 'The row freezes solid, cracks, and shatters.', dur: 3.6 },
  { id: 'balloons', name: 'Balloons', blurb: 'Three balloons carry the row off into the sky.', dur: 4.4 },
  { id: 'wreck', name: 'Wrecking ball', blurb: 'A wrecking ball swings in and knocks the row off the screen.', dur: 3.6 },
  { id: 'shred', name: 'Shredder', blurb: 'The row feeds into a paper shredder and comes out in strips.', dur: 4.2 },
  { id: 'trapdoor', name: 'Trapdoor', blurb: 'Two doors swing open, the row hangs for a beat, then drops.', dur: 3.4 },
  {
    id: 'mosasaur',
    name: 'Mosasaurus',
    blurb: 'The row cracks into a V, everything slides into the gap, and a mosasaurus leaps up to gobble it all.',
    dur: 5.4,
  },
]
export const gagOf = (id: Fx) => GAGS.find((g) => g.id === id)!

/**
 * Deals `count` gags from `pool` in a random order. Every gag in the pool is used once before any
 * comes round again, and the same gag never plays twice in a row unless it is the only one.
 * An empty pool means every gag there is.
 */
export function dealGags(count: number, pool: readonly Fx[], random: () => number = Math.random): Fx[] {
  const from = pool.length ? pool : GAGS.map((g) => g.id)
  const dealt: Fx[] = []
  while (dealt.length < count) {
    const deck = [...from]
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[deck[i], deck[j]] = [deck[j], deck[i]]
    }
    if (deck.length > 1 && deck[0] === dealt[dealt.length - 1]) [deck[0], deck[1]] = [deck[1], deck[0]]
    dealt.push(...deck)
  }
  return dealt.slice(0, count)
}

const v = (vars: Record<string, string | number>) => vars as CSSProperties
const many = (n: number, style?: (i: number) => Record<string, string | number>) =>
  Array.from({ length: n }, (_, i) => <i key={i} style={v({ '--i': i, ...(style?.(i) ?? {}) })} />)
/** A fixed scatter, so a gag looks the same every time it plays. */
const rnd = (i: number, k: number) => {
  const x = Math.sin((i + 1) * 12.9898 * k) * 43758.5453
  return x - Math.floor(x)
}

export type RowParts = { num: ReactNode; thumb: ReactNode; name: string; tag: ReactNode }

/** What the newer gags draw inside an eliminated row. `body` is the row as it normally looks. */
export function gagMarkup(fx: Fx, body: ReactNode, parts: RowParts): ReactNode {
  switch (fx) {
    case 'boulder':
      return (
        <>
          <div className="fx-box fx-wipe">{body}</div>
          <span className="fx-prop fx-flat" aria-hidden />
          <Boulder />
        </>
      )
    case 'monster':
      return (
        <>
          <div className="fx-box fx-wipe">{body}</div>
          <span className="fx-prop fx-crumbs" aria-hidden>
            {many(7)}
          </span>
          <Monster />
          <span className="fx-prop fx-burp" aria-hidden>
            Burp!
          </span>
        </>
      )
    case 'blackhole':
      return (
        <>
          <div className="fx-box fx-suck">{body}</div>
          <span className="fx-prop fx-hole" aria-hidden>
            <i />
            <b />
          </span>
        </>
      )
    case 'fire':
      return (
        <>
          <div className="fx-box fx-burn">{body}</div>
          <span className="fx-prop fx-box fx-char" aria-hidden />
          <span className="fx-prop fx-ember" aria-hidden />
          <span className="fx-prop fx-flames" aria-hidden>
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} style={v({ '--i': i })}>
                <b />
              </i>
            ))}
          </span>
          <span className="fx-prop fx-ash" aria-hidden>
            {many(9, (i) => ({ '--x': `${Math.round((rnd(i, 3) - 0.5) * 26)}px`, '--s': (0.6 + rnd(i, 5) * 0.9).toFixed(2) }))}
          </span>
          <Match />
        </>
      )
    case 'tilt': {
      // Everything on the row slides off on its own, the right-hand end first.
      const letters = [...parts.name]
      const total = letters.length + 3
      const slide = (k: number) => v({ '--t': ((k / total) * 0.24).toFixed(4) })
      return (
        <div className="fx-box fx-plank">
          <div className="rp-body">
            <span className="fx-slide" style={slide(total)}>
              {parts.num}
            </span>
            <span className="fx-slide" style={slide(total - 1)}>
              {parts.thumb}
            </span>
            <span className="rp-name fx-letters" aria-label={parts.name}>
              {letters.map((ch, i) => (
                <span key={i} className="fx-slide" style={slide(letters.length - i)} aria-hidden>
                  {ch}
                </span>
              ))}
            </span>
            <span className="fx-slide" style={slide(0)}>
              {parts.tag}
            </span>
          </div>
          <span className="fx-prop fx-bolt" aria-hidden />
        </div>
      )
    }
    case 'ufo':
      return (
        <>
          <span className="fx-prop fx-beam" aria-hidden />
          <div className="fx-box fx-abduct">{body}</div>
          <Ufo />
        </>
      )
    case 'ice':
      return (
        <>
          <div className="fx-box fx-freeze">
            {body}
            <span className="fx-prop fx-frost" aria-hidden />
            <span className="fx-prop fx-icicles" aria-hidden>
              {many(6, (i) => ({ '--len': (0.35 + rnd(i, 7) * 0.5).toFixed(2) }))}
            </span>
            <svg className="fx-prop fx-crack" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
              <polyline points="0,6 9,3 17,7 26,2 35,6 44,3 52,8 61,4 70,7 79,2 88,6 100,4" />
            </svg>
          </div>
          <span className="fx-prop fx-shards" aria-hidden>
            {many(14, (i) => ({
              '--x': `${Math.round((rnd(i, 2) - 0.5) * 150)}px`,
              '--u': `${-Math.round(18 + rnd(i, 4) * 46)}px`,
              '--r': `${Math.round((rnd(i, 6) - 0.5) * 620)}deg`,
              '--w': (0.55 + rnd(i, 8) * 0.7).toFixed(2),
            }))}
          </span>
        </>
      )
    case 'balloons':
      return (
        <div className="fx-box fx-float">
          {body}
          <span className="fx-prop fx-balloons" aria-hidden>
            {many(3)}
          </span>
        </div>
      )
    case 'wreck':
      return (
        <>
          <div className="fx-box fx-knock">{body}</div>
          <span className="fx-prop fx-pow" aria-hidden />
          <span className="fx-prop fx-pendulum" aria-hidden>
            <i className="fx-chain" />
            <i className="fx-ball" />
          </span>
        </>
      )
    case 'shred':
      return (
        <>
          <div className="fx-feed">
            <div>{body}</div>
          </div>
          <span className="fx-prop fx-strips" aria-hidden>
            {Array.from({ length: 10 }, (_, i) => (
              <i
                key={i}
                style={v({
                  '--i': i,
                  '--x': `${Math.round((rnd(i, 2) - 0.5) * 70)}px`,
                  '--r': `${Math.round((rnd(i, 4) - 0.5) * 150)}deg`,
                  '--t': (rnd(i, 6) * 0.06).toFixed(3),
                })}
              >
                <div>{body}</div>
              </i>
            ))}
          </span>
          <span className="fx-prop fx-shredder" aria-hidden />
        </>
      )
    case 'mosasaur': {
      // Each half is the whole row cut down to its side of the crack, so whatever slides past the middle is gone.
      const letters = [...parts.name]
      const total = letters.length + 3
      const half = (side: 'l' | 'r') => {
        // Whatever is nearest the crack sets off first.
        const t = (k: number) => v({ '--t': (((side === 'l' ? total - k : k) / total) * 0.05).toFixed(4) })
        return (
          <div className={`fx-vhalf fx-vhalf-${side}`} aria-hidden={side === 'r' || undefined}>
            <div className="rp-body">
              <span className="fx-vslide" style={t(0)}>
                {parts.num}
              </span>
              <span className="fx-vslide" style={t(1)}>
                {parts.thumb}
              </span>
              <span className="rp-name fx-letters" aria-label={parts.name}>
                {letters.map((ch, i) => (
                  <span key={i} className="fx-vslide" style={t(i + 2)} aria-hidden>
                    {ch}
                  </span>
                ))}
              </span>
              <span className="fx-vslide" style={t(total)}>
                {parts.tag}
              </span>
            </div>
          </div>
        )
      }
      // The same letters, tumbling out of the bottom of the crack.
      const bits = letters.filter((ch) => ch.trim())
      return (
        <div className="fx-box fx-vee">
          <Mosasaurus />
          <span className="fx-prop fx-drops" aria-hidden>
            {bits.map((ch, i) => (
              <i
                key={i}
                style={v({
                  '--t': ((i / bits.length) * 0.1).toFixed(4),
                  '--x': `${Math.round((rnd(i, 3) - 0.5) * 30)}px`,
                  '--r': `${Math.round((rnd(i, 5) - 0.5) * 560)}deg`,
                })}
              >
                {ch}
              </i>
            ))}
          </span>
          {half('l')}
          {half('r')}
          <svg className="fx-prop fx-vcrack" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <polyline points="51,0 49,30 51.5,55 48.5,80 50.5,100" />
          </svg>
          <span className="fx-prop fx-chomp" aria-hidden>
            Chomp!
          </span>
        </div>
      )
    }
    case 'trapdoor':
      return (
        <>
          <span className="fx-prop fx-pit" aria-hidden />
          <div className="fx-fall">
            <div>{body}</div>
          </div>
          <span className="fx-prop fx-door fx-door-a" aria-hidden />
          <span className="fx-prop fx-door fx-door-b" aria-hidden />
          <span className="fx-prop fx-bang" aria-hidden>
            !
          </span>
        </>
      )
    default:
      return body
  }
}

function Boulder() {
  return (
    <svg className="fx-prop fx-boulder" viewBox="0 0 100 100" aria-hidden>
      <path
        d="M50 4C68 2 85 12 93 29C101 46 97 67 86 81C74 96 53 99 35 94C17 88 5 73 3 54C1 34 12 15 30 8C36 5 43 4 50 4Z"
        fill="#8f867a"
        stroke="#4d463d"
        strokeWidth="3"
      />
      <path d="M22 26C34 12 56 8 74 16C62 16 44 20 32 32C26 38 22 46 20 54C16 44 16 34 22 26Z" fill="#b3aa9d" opacity=".8" />
      <path d="M60 84C74 80 86 68 90 52C92 66 84 82 68 90C62 92 54 93 48 92C52 90 56 87 60 84Z" fill="#6b645a" opacity=".8" />
      <path d="M40 40L52 50L46 62M52 50L66 46M30 70L40 74" fill="none" stroke="#4d463d" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="70" cy="30" r="4" fill="#6b645a" />
      <circle cx="28" cy="52" r="3" fill="#6b645a" />
      <circle cx="62" cy="68" r="5" fill="#756d62" />
    </svg>
  )
}

function Monster() {
  return (
    <span className="fx-prop fx-monster" aria-hidden>
      <svg viewBox="0 0 124 104">
        <g className="fx-foot fx-foot-a">
          <ellipse cx="40" cy="97" rx="12" ry="6" fill="#ff9d3c" />
        </g>
        <g className="fx-foot fx-foot-b">
          <ellipse cx="66" cy="98" rx="12" ry="6" fill="#ff9d3c" />
        </g>
        <ellipse cx="48" cy="58" rx="40" ry="38" fill="#7a4fe0" />
        <path d="M14 44L4 36L16 38L8 26L22 34" fill="#7a4fe0" />
        <ellipse cx="84" cy="58" rx="26" ry="20" fill="#4a0f2a" />
        <g className="fx-jaw fx-jaw-b">
          <path d="M30 58L118 60C116 82 98 96 74 96C50 96 32 82 30 58Z" fill="#6a41cf" />
          <path d="M60 61L66 50L72 61ZM76 61L82 50L88 61ZM92 61L98 51L104 61Z" fill="#fff" />
          <path d="M44 74C54 86 76 90 96 82" fill="none" stroke="#5a34b8" strokeWidth="3" strokeLinecap="round" />
        </g>
        <g className="fx-jaw fx-jaw-a">
          <path d="M30 58C22 30 46 6 80 8C106 10 120 30 118 54Z" fill="#8a5ff0" />
          <path d="M58 55L64 66L70 55ZM74 55L80 66L86 55ZM90 55L96 65L102 55ZM104 54L109 63L114 54Z" fill="#fff" />
          <path d="M52 12L46 -4L64 9Z" fill="#ffc53d" />
          <path d="M84 9L90 -6L98 12Z" fill="#ffc53d" />
          <circle cx="82" cy="30" r="12" fill="#fff" />
          <circle cx="86" cy="31" r="5.5" fill="#1b1030" />
          <circle cx="88" cy="29" r="1.8" fill="#fff" />
          <path d="M68 16C76 11 88 11 96 17" fill="none" stroke="#3d2280" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      </svg>
    </span>
  )
}

/** Seen from the side, leaping straight up: the upper jaw on the left, the lower on the right. */
function Mosasaurus() {
  return (
    <svg className="fx-prop fx-mosa" viewBox="-14 0 188 520" aria-hidden>
      {/* tail, body and flippers */}
      <path d="M80 440C70 470 62 492 40 512C62 512 76 504 80 492C84 504 98 512 120 512C98 492 90 470 80 440Z" fill="#17495c" />
      <path d="M22 318C2 322 -10 340 -12 360C6 356 22 346 32 334Z" fill="#17495c" />
      <path d="M138 318C158 322 170 340 172 360C154 356 138 346 128 334Z" fill="#17495c" />
      <path d="M36 214C6 222 -10 250 -12 282C12 272 34 256 46 236Z" fill="#1a5266" />
      <path d="M124 214C154 222 170 250 172 282C148 272 126 256 114 236Z" fill="#1a5266" />
      <path
        d="M46 158C34 200 26 250 30 300C34 360 58 420 80 462C102 420 126 360 130 300C134 250 126 200 114 158Z"
        fill="#1f6079"
        stroke="#123c4c"
        strokeWidth="2"
      />
      <path d="M64 178C56 230 56 300 64 360C68 392 74 420 80 440C86 420 92 392 96 360C104 300 104 230 96 178Z" fill="#cfeaf0" />
      <path d="M40 220C46 226 52 228 58 226M36 262C44 270 52 272 60 270M38 306C46 314 54 316 62 314" fill="none" stroke="#123c4c" strokeWidth="3" strokeLinecap="round" />
      {/* the inside of the mouth */}
      <g className="fx-mmouth">
        <path d="M80 166L38 40C62 22 98 22 122 40Z" fill="#7d1f3c" />
        <path d="M80 160L62 70C74 62 86 62 98 70Z" fill="#e2708d" />
      </g>
      <g className="fx-mjaw fx-mjaw-b">
        <path d="M80 166L80 22C90 14 100 22 102 40C106 80 110 122 112 166Z" fill="#2a7890" stroke="#123c4c" strokeWidth="2" />
        <path d="M96 40C100 80 104 122 106 162L112 166C110 122 106 80 102 40Z" fill="#cfeaf0" />
        <path d="M81 40L71 46L81 52ZM81 60L71 66L81 72ZM81 80L71 86L81 92ZM81 100L71 106L81 112ZM81 120L72 126L81 132Z" fill="#fff" />
      </g>
      <g className="fx-mjaw fx-mjaw-a">
        <path d="M80 166L80 12C68 4 54 12 50 32C44 74 44 122 46 166Z" fill="#1f6079" stroke="#123c4c" strokeWidth="2" />
        <path d="M79 30L90 36L79 42ZM79 50L90 56L79 62ZM79 70L90 76L79 82ZM79 90L90 96L79 102ZM79 110L89 116L79 122ZM79 130L88 135L79 140Z" fill="#fff" />
        <circle cx="60" cy="128" r="8" fill="#ffd43b" stroke="#123c4c" strokeWidth="1.5" />
        <ellipse cx="60" cy="128" rx="2.4" ry="6" fill="#10202a" />
        <path d="M50 114C56 108 66 108 72 114" fill="none" stroke="#123c4c" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="60" cy="30" rx="2.4" ry="3.6" fill="#123c4c" />
      </g>
    </svg>
  )
}

function Match() {
  return (
    <span className="fx-prop fx-match" aria-hidden>
      <svg viewBox="0 0 16 64">
        <rect x="6" y="12" width="4" height="50" rx="1.5" fill="#d9b382" stroke="#9a7648" strokeWidth=".8" />
        <ellipse cx="8" cy="11" rx="4.6" ry="6" fill="#c8352b" />
      </svg>
      <i />
    </span>
  )
}

function Ufo() {
  return (
    <svg className="fx-prop fx-ufo" viewBox="0 0 120 64" aria-hidden>
      <path d="M38 30C38 12 82 12 82 30Z" fill="#aee9ff" stroke="#3d8fb5" strokeWidth="2" />
      <ellipse cx="54" cy="22" rx="6" ry="4" fill="#fff" opacity=".7" />
      <circle cx="60" cy="24" r="6" fill="#6fd66a" />
      <circle cx="57.500" cy="23" r="1.4" fill="#12301a" />
      <circle cx="62.500" cy="23" r="1.4" fill="#12301a" />
      <ellipse cx="60" cy="36" rx="56" ry="13" fill="#9aa4b8" stroke="#4d566b" strokeWidth="2" />
      <ellipse cx="60" cy="33" rx="46" ry="7" fill="#c9d0de" />
      <ellipse cx="60" cy="47" rx="20" ry="5" fill="#59627a" />
      <g className="fx-lights">
        <circle cx="18" cy="38" r="3.4" />
        <circle cx="39" cy="43" r="3.4" />
        <circle cx="60" cy="45" r="3.4" />
        <circle cx="81" cy="43" r="3.4" />
        <circle cx="102" cy="38" r="3.4" />
      </g>
    </svg>
  )
}
