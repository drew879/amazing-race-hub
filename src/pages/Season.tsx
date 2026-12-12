import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Flex, Heading, IconButton, Text, Tooltip } from '@radix-ui/themes'
import { ChevronLeftIcon, EnterFullScreenIcon, StackIcon } from '@radix-ui/react-icons'
import { seasonByNumber, teamsBySeason, thumbUrl, type Team } from '../data'
import { goHome } from '../lib/router'
import { useSeen } from '../lib/seen'
import { seededShuffle } from '../lib/shuffle'
import { CardStage, type StageHandle, type StageMode } from '../components/CardStage'

export function SeasonPage({ n }: { n: number }) {
  const season = seasonByNumber.get(n)
  const { seen } = useSeen()
  const isSeen = seen.has(n)
  const all = teamsBySeason[String(n)]

  // Seen seasons run from 1st place to last. Unseen seasons use a fixed shuffle, so the order gives nothing away.
  const teams = useMemo<Team[] | null>(() => {
    if (!all) return null
    return isSeen ? [...all].sort((a, b) => a.place - b.place) : seededShuffle(all, n)
  }, [all, isSeen, n])

  const stage = useRef<StageHandle>(null)
  const [active, setActive] = useState(0)
  const [mode, setMode] = useState<StageMode>('stack')
  const onActive = useCallback((i: number) => setActive(i), [])
  const onMode = useCallback((m: StageMode) => setMode(m), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') stage.current?.step(1)
      else if (e.key === 'ArrowLeft') stage.current?.step(-1)
      else if (e.key === 'Enter') stage.current?.setMode('focus')
      else if (e.key === 'Escape') mode === 'focus' ? stage.current?.setMode('stack') : goHome()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode])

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
            {season.year} · {isSeen ? 'Results' : 'Meet the teams'}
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
          <TeamStrip teams={teams} active={active} showPlace={isSeen} onPick={(i) => stage.current?.jump(i)} />
          <CardStage
            key={`${n}-${isSeen}`}
            ref={stage}
            teams={teams}
            loop={!isSeen}
            showResult={isSeen}
            legs={season.legs}
            onActive={onActive}
            onMode={onMode}
          />
          <div className="stage-foot" data-mode={mode} aria-hidden={mode === 'focus'}>
            <Text size="1" color="gray">
              {active + 1} of {teams.length} · Swipe to browse, tap a card to open
            </Text>
          </div>
        </>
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
  )
}

function TeamStrip(props: { teams: Team[]; active: number; showPlace: boolean; onPick: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current?.children[props.active] as HTMLElement | undefined
    const box = ref.current
    if (!el || !box) return
    box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' })
  }, [props.active])
  return (
    <nav className="strip" ref={ref} aria-label="Teams">
      {props.teams.map((t, i) => (
        <button
          key={t.id}
          className="strip-item"
          data-active={i === props.active}
          onClick={() => props.onPick(i)}
          aria-label={props.showPlace ? `${t.name}, place ${t.place}` : t.name}
          aria-current={i === props.active}
        >
          <img src={thumbUrl(t.id)} alt="" width={44} height={44} draggable={false} />
          {props.showPlace && <span className="strip-place">{t.place}</span>}
        </button>
      ))}
    </nav>
  )
}
