import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Flex, Heading, IconButton, Spinner, Text, Tooltip } from '@radix-ui/themes'
import { ChevronLeftIcon, EnterFullScreenIcon, EyeOpenIcon, PlayIcon, StackIcon } from '@radix-ui/react-icons'
import { seasonByNumber, teamsBySeason, thumbUrl, type Team } from '../data'
import { episodesOf, standingAfter, standingInfo, watchOf, type CardInfo } from '../data/episodes'
import type { ReplayData } from '../replay/data'
import { closeReplay, goHome, goReplay } from '../lib/router'
import { useSeen } from '../lib/seen'
import { seededShuffle } from '../lib/shuffle'
import { CardStage, type StageHandle, type StageMode } from '../components/CardStage'
import { EpisodeDialog } from '../components/EpisodeDialog'
import { SyncDialog } from '../components/SyncDialog'
import { finalInfo } from '../components/TeamCard'

// The globe brings a 3D library with it, so it only loads when someone opens a replay.
const Replay = lazy(() => import('../replay/Replay'))

// Leg-by-leg results are a large file, so they load only for a season that needs standings.
let legsCache: Record<string, ReplayData> | null = null
function useLegs(wanted: boolean) {
  const [legs, setLegs] = useState(legsCache)
  useEffect(() => {
    if (!wanted || legs) return
    let live = true
    import('../replay/data').then((m) => {
      legsCache = m.replays
      if (live) setLegs(m.replays)
    })
    return () => {
      live = false
    }
  }, [wanted, legs])
  return legs
}

export function SeasonPage({ n, replay }: { n: number; replay: boolean }) {
  const season = seasonByNumber.get(n)
  const { seen, progress, mode: sync, save, setEpisodes } = useSeen()
  const watch = watchOf(n, seen, progress)
  const isSeen = watch.state === 'seen'
  const underWay = watch.state === 'progress'
  const all = teamsBySeason[String(n)]
  const legsData = useLegs(underWay)?.[String(n)]

  // Where every team stands after the last episode seen. It reads nothing from later in the season.
  const standing = useMemo(
    () => (underWay && legsData && all ? standingAfter(legsData, all, episodesOf(n), watch.ep) : null),
    [underWay, legsData, all, n, watch.ep],
  )
  const ranked = !!standing && standing.racing.length > 0
  const waiting = underWay && !!season?.hasReplay && !standing

  // A replay only covers what has been seen: the whole race for a seen season, the race so far for one under way.
  const canReplay = !!season?.hasReplay && !!all && (isSeen || ranked)
  const inReplay = replay && canReplay

  // Seen seasons run from 1st place to last. A season under way runs from the current leader down, then the teams
  // already out. Unseen seasons use a fixed shuffle, so the order gives nothing away.
  const view = useMemo<{ teams: Team[]; info?: Map<string, CardInfo> } | null>(() => {
    if (!all || !season || waiting) return null
    if (isSeen) {
      const teams = [...all].sort((a, b) => a.place - b.place)
      return { teams, info: new Map(teams.map((t) => [t.id, finalInfo(t, season.legs)])) }
    }
    if (standing && ranked) {
      const byId = new Map(all.map((t) => [t.id, t]))
      const order = [...standing.racing, ...standing.out.map((o) => o.id)]
      return { teams: order.map((id) => byId.get(id)!), info: standingInfo(standing, episodesOf(n)) }
    }
    return { teams: seededShuffle(all, n) }
  }, [all, season, waiting, isSeen, standing, ranked, n])
  const teams = view?.teams ?? null

  const episode = underWay ? watch.episode : null
  const cut = useMemo(
    () => (episode ? { ep: watch.ep, legs: episode.done, mid: episode.mid ?? null } : undefined),
    [episode, watch.ep],
  )

  const [episodesOpen, setEpisodesOpen] = useState(false)
  const [syncOpen, setSyncOpen] = useState(false)

  const stage = useRef<StageHandle>(null)
  const [active, setActive] = useState(0)
  const [mode, setMode] = useState<StageMode>('stack')
  const onActive = useCallback((i: number) => setActive(i), [])
  const onMode = useCallback((m: StageMode) => setMode(m), [])

  useEffect(() => {
    if (inReplay || episodesOpen || syncOpen) return
    const onKey = (e: KeyboardEvent) => {
      // A dialog that has just closed on this same key press has already used it.
      if (e.defaultPrevented) return
      if (e.key === 'ArrowRight') stage.current?.step(1)
      else if (e.key === 'ArrowLeft') stage.current?.step(-1)
      else if (e.key === 'Enter') stage.current?.setMode('focus')
      else if (e.key === 'Escape') mode === 'focus' ? stage.current?.setMode('stack') : goHome()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, inReplay, episodesOpen, syncOpen])

  if (!season) {
    return (
      <div className="season-page">
        <Flex direction="column" align="center" justify="center" gap="3" flexGrow="1">
          <Text color="gray">That season is not in the list.</Text>
          <Button onClick={goHome}>Back to seasons</Button>
        </Flex>
      </div>
    )
  }

  return (
    <div className="season-page">
      {inReplay && (
        <Suspense
          fallback={
            <div className="replay-loading">
              <Spinner size="3" />
            </div>
          }
        >
          <Replay
            n={n}
            onClose={() => closeReplay(n)}
            cut={cut}
          />
        </Suspense>
      )}
      <div className="season-main-view" inert={inReplay} data-hidden={inReplay}>
      <header className="season-bar">
        <Button variant="ghost" color="gray" size="2" onClick={goHome} className="back">
          <ChevronLeftIcon />
          Seasons
        </Button>
        <div className="season-title">
          <Heading as="h1" size="3" weight="bold">
            Season {n}
          </Heading>
          <Text size="1" color="gray">
            {season.subtitle ? `${season.subtitle} · ` : ''}
            {season.year} · {isSeen ? 'Results' : underWay ? `Episode ${watch.ep} of ${watch.total}` : 'Meet the teams'}
          </Text>
        </div>
        {teams ? (
          <Tooltip content={mode === 'stack' ? 'Open the front card' : 'Show all teams'}>
            <IconButton
              variant="soft"
              color="gray"
              size="2"
              aria-label={mode === 'stack' ? 'Open the front card' : 'Show all teams'}
              onClick={() => stage.current?.setMode(mode === 'stack' ? 'focus' : 'stack')}
            >
              {mode === 'stack' ? <EnterFullScreenIcon /> : <StackIcon />}
            </IconButton>
          </Tooltip>
        ) : (
          <span />
        )}
      </header>

      {teams ? (
        <>
          <TeamStrip teams={teams} info={view?.info} active={active} onPick={(i) => stage.current?.jump(i)} />
          <CardStage
            key={`${n}-${watch.state}-${watch.ep}-${ranked}`}
            ref={stage}
            teams={teams}
            loop={!view?.info}
            info={view?.info}
            onActive={onActive}
            onMode={onMode}
          />
          <div className="season-actions" data-mode={mode}>
            {canReplay && (
              <Button
                size="2"
                variant="soft"
                radius="full"
                tabIndex={mode === 'focus' ? -1 : 0}
                onClick={() => goReplay(n)}
              >
                <PlayIcon />
                {isSeen ? 'Replay the race' : 'Replay so far'}
              </Button>
            )}
            {watch.total > 0 && (
              <Button
                size="2"
                variant="soft"
                color="gray"
                radius="full"
                tabIndex={mode === 'focus' ? -1 : 0}
                onClick={() => setEpisodesOpen(true)}
                aria-label={`Episodes seen: ${watch.ep} of ${watch.total}. Tap to change.`}
              >
                <EyeOpenIcon />
                {isSeen ? `Seen all ${watch.total}` : underWay ? `Seen ${watch.ep} of ${watch.total}` : 'Mark episodes seen'}
              </Button>
            )}
            {sync === 'editor' && save === 'error' && (
              <Button
                size="2"
                variant="soft"
                color="red"
                radius="full"
                tabIndex={mode === 'focus' ? -1 : 0}
                onClick={() => setSyncOpen(true)}
              >
                Not saved
              </Button>
            )}
          </div>
          <div className="stage-foot" data-mode={mode} aria-hidden={mode === 'focus'}>
            <Text as="div" size="1" color="gray">
              {active + 1} of {teams.length} · Swipe to browse, tap a card to open
            </Text>
          </div>
        </>
      ) : waiting ? (
        <Flex align="center" justify="center" flexGrow="1">
          <Spinner size="3" />
        </Flex>
      ) : (
        <Flex direction="column" align="center" justify="center" flexGrow="1" px="5" gap="4">
          <Card size="3" style={{ maxWidth: 360 }}>
            <Flex direction="column" gap="2">
              <Heading size="4">Teams are on the way</Heading>
              <Text size="2" color="gray">
                Season {n} had {season.teamCount} teams racing {season.legs} legs through {season.countries} countries.
                Their portraits and bios arrive with the full rollout. Seasons 5 and 17 are ready now.
              </Text>
              <Button mt="2" onClick={goHome}>
                Back to seasons
              </Button>
            </Flex>
          </Card>
        </Flex>
      )}
      </div>
      <EpisodeDialog
        n={n}
        watch={watch}
        open={episodesOpen}
        onOpenChange={setEpisodesOpen}
        onSave={(k) => setEpisodes(n, k, watch.total)}
      />
      <SyncDialog open={syncOpen} onOpenChange={setSyncOpen} />
    </div>
  )
}

function TeamStrip(props: { teams: Team[]; info?: ReadonlyMap<string, CardInfo>; active: number; onPick: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current?.children[props.active] as HTMLElement | undefined
    const box = ref.current
    if (!el || !box) return
    box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' })
  }, [props.active])
  return (
    <nav className="strip" ref={ref} aria-label="Teams">
      {props.teams.map((t, i) => {
        const info = props.info?.get(t.id)
        return (
          <button
            key={t.id}
            className="strip-item"
            data-active={i === props.active}
            data-out={info?.out || undefined}
            onClick={() => props.onPick(i)}
            aria-label={info ? `${t.name}, ${info.out ? 'out of the race' : `place ${info.place}`}` : t.name}
            aria-current={i === props.active}
          >
            <img src={thumbUrl(t.id)} alt="" width={44} height={44} draggable={false} />
            {info && <span className="strip-place">{info.place}</span>}
          </button>
        )
      })}
    </nav>
  )
}
