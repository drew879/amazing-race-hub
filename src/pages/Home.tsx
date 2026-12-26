import { useMemo, useState } from 'react'
import { AlertDialog, Box, Button, Checkbox, Flex, Heading, Progress, SegmentedControl, Text } from '@radix-ui/themes'
import { ArrowDownIcon, ArrowUpIcon, ChevronRightIcon, Link2Icon, MobileIcon } from '@radix-ui/react-icons'
import { motion } from 'motion/react'
import { headUrl, seasons, type Season } from '../data'
import { watchOf, type Watch } from '../data/episodes'
import { useStored } from '../lib/prefs'
import { goLab, goSeason } from '../lib/router'
import { useSeen } from '../lib/seen'
import { SyncDialog } from '../components/SyncDialog'

type SortKey = 'season' | 'rating' | 'rank'
type Sort = { key: SortKey; dir: 1 | -1 }
type Filter = 'all' | Watch['state']
const FILTERS: { value: Filter; label: string; empty: string }[] = [
  { value: 'all', label: 'All', empty: '' },
  { value: 'seen', label: 'Seen', empty: 'No seasons marked as seen yet.' },
  { value: 'progress', label: 'In progress', empty: 'No season under way. Open a season and mark the episodes you have seen.' },
  { value: 'unseen', label: 'Unseen', empty: 'Every season has been started.' },
]
/** The old "Seen only" switch, for a device that last used the app before the filter had four choices. */
const firstFilter = (): Filter => {
  try {
    return localStorage.getItem('hub.seenOnly') === 'true' ? 'seen' : 'all'
  } catch {
    return 'all'
  }
}

/** Direction a column starts in the first time it is tapped. */
const FIRST_DIR: Record<SortKey, 1 | -1> = { season: 1, rating: -1, rank: 1 }

const sorters: Record<SortKey, (a: Season, b: Season) => number> = {
  season: (a, b) => a.n - b.n,
  // Ties on rating fall back to season number, which keeps this sort distinct from the ranking.
  rating: (a, b) => a.rating - b.rating,
  rank: (a, b) => a.rank - b.rank,
}

export function Home() {
  const { seen, progress, mode, save, unsaved, setSeen } = useSeen()
  const [sort, setSort] = useStored<Sort>('hub.sort', { key: 'season', dir: 1 }, (v: any) => v && v.key in sorters)
  const [filter, setFilter] = useStored<Filter>('hub.filter', firstFilter(), (v) => FILTERS.some((f) => f.value === v))
  const [confirm, setConfirm] = useState<Season | null>(null)
  const [syncOpen, setSyncOpen] = useState(false)

  const watches = useMemo(() => new Map(seasons.map((s) => [s.n, watchOf(s.n, seen, progress)])), [seen, progress])
  const rows = useMemo(() => {
    const list = seasons.filter((s) => filter === 'all' || watches.get(s.n)!.state === filter)
    const by = sorters[sort.key]
    return list.sort((a, b) => by(a, b) * sort.dir || a.n - b.n)
  }, [sort, filter, watches])
  const underWay = [...watches.values()].filter((w) => w.state === 'progress').length

  const tapSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: FIRST_DIR[key] }))

  const toggleSeen = (s: Season) => {
    if (seen.has(s.n)) setSeen(s.n, false)
    else setConfirm(s) // marking a season seen reveals its results, so it asks first, also for one under way
  }

  // A device with no access token keeps its changes to itself.
  const SyncIcon = mode === 'editor' ? Link2Icon : MobileIcon
  const syncLabel =
    mode === 'editor' ? (save === 'saving' ? 'Saving' : save === 'error' ? 'Not saved' : 'Shared') : unsaved > 0 ? 'On this device' : 'This device'

  return (
    <Box className="home">
      <header className="home-head">
        <Flex justify="between" align="start" gap="3">
          <Box>
            <Text as="div" size="1" weight="medium" className="eyebrow">
              The Amazing Race
            </Text>
            <Heading as="h1" size="8" weight="bold" mt="1">
              Seasons
            </Heading>
          </Box>
          <Button
            variant="soft"
            color={save === 'error' ? 'red' : 'gray'}
            size="1"
            mt="1"
            onClick={() => setSyncOpen(true)}
            aria-label={`Seen list: ${syncLabel}`}
          >
            <SyncIcon />
            {syncLabel}
          </Button>
        </Flex>
        <Text as="p" size="2" color="gray" mt="2">
          All 37 seasons, ranked and rated by one fan. Tap a season to meet its teams.
        </Text>
      </header>

      <div className="table-head">
        <SegmentedControl.Root
          value={filter}
          onValueChange={(v) => setFilter(v as Filter)}
          size="2"
          className="filter"
          aria-label="Show seasons"
        >
          {FILTERS.map((f) => (
            <SegmentedControl.Item key={f.value} value={f.value}>
              {f.label}
            </SegmentedControl.Item>
          ))}
        </SegmentedControl.Root>
        <Text as="div" size="1" color="gray" align="right" className="tally">
          {seen.size} seen{underWay > 0 ? ` · ${underWay} in progress` : ''} · {seasons.length - seen.size - underWay} to go
        </Text>
        <div className="row cols" role="row">
          <SortButton label="Season" active={sort.key === 'season'} dir={sort.dir} onClick={() => tapSort('season')} />
          <SortButton label="Rating" active={sort.key === 'rating'} dir={sort.dir} onClick={() => tapSort('rating')} />
          <SortButton label="Rank" active={sort.key === 'rank'} dir={sort.dir} onClick={() => tapSort('rank')} align="end" />
          <Text size="1" weight="medium" color="gray" align="center" className="col-label">
            Seen
          </Text>
        </div>
      </div>

      <ol className="rows">
        {rows.map((s) => (
          <SeasonRow key={s.n} season={s} watch={watches.get(s.n)!} onToggle={() => toggleSeen(s)} />
        ))}
        {rows.length === 0 && (
          <Text as="p" color="gray" size="2" align="center" my="6">
            {FILTERS.find((f) => f.value === filter)!.empty}
          </Text>
        )}
      </ol>

      <Text as="p" size="1" color="gray" mt="5" align="center">
        Rankings and ratings from a post on r/TheAmazingRace. Team details and photos via the Amazing Race Wiki.
      </Text>
      <Flex justify="center" mt="3">
        <Button variant="ghost" size="1" onClick={goLab}>
          Pick your elimination animations
        </Button>
      </Flex>

      <AlertDialog.Root open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialog.Content maxWidth="400px">
          <AlertDialog.Title>Mark Season {confirm?.n} as seen?</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Its winners will show in the table, and its page will list every team by finishing place.
          </AlertDialog.Description>
          <Flex gap="3" mt="4" justify="end">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray">
                Not yet
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button onClick={() => confirm && setSeen(confirm.n, true)}>Mark as seen</Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>

      <SyncDialog open={syncOpen} onOpenChange={setSyncOpen} />
    </Box>
  )
}

function SortButton(props: { label: string; active: boolean; dir: 1 | -1; onClick: () => void; align?: 'end' }) {
  const Arrow = props.dir === 1 ? ArrowUpIcon : ArrowDownIcon
  return (
    <button
      className="sort"
      data-active={props.active}
      data-align={props.align}
      onClick={props.onClick}
      aria-label={`Sort by ${props.label.toLowerCase()}`}
      aria-pressed={props.active}
    >
      {props.label}
      {props.active && <Arrow width={12} height={12} />}
    </button>
  )
}

function SeasonRow({ season: s, watch, onToggle }: { season: Season; watch: Watch; onToggle: () => void }) {
  const seen = watch.state === 'seen'
  const underWay = watch.state === 'progress'
  return (
    <motion.li
      layout="position"
      transition={{ type: 'spring', stiffness: 420, damping: 38 }}
      className="season"
      data-seen={seen}
      data-progress={underWay}
      data-sub={!!s.subtitle}
    >
      <button className="row season-main" onClick={() => goSeason(s.n)} aria-label={`Open Season ${s.n}`}>
        <span className="cell-season">
          <span className="season-n">{s.n}</span>
          <span className="season-meta">
            <Text size="1" color="gray">
              {s.year}
            </Text>
          </span>
        </span>
        <span className="cell-rating">
          <Progress value={s.rating * 10} size="2" aria-label={`Rated ${s.rating} out of 10`} />
          <Text size="3" weight="bold" className="score">
            {s.rating}
            <Text size="1" color="gray" weight="regular">
              /10
            </Text>
          </Text>
        </span>
        <Text size="2" color="gray" align="right" className="cell-rank">
          #{s.rank}
        </Text>
        <span />
      </button>
      <label className="seen-hit">
        <Checkbox
          size="3"
          checked={seen ? true : underWay ? 'indeterminate' : false}
          onCheckedChange={onToggle}
          aria-label={underWay ? `Season ${s.n} in progress. Mark the whole season as seen.` : `Season ${s.n} seen`}
        />
      </label>
      {s.subtitle && (
        <span className="subtitle">
          <Text size="1" color="gray">
            {s.subtitle}
          </Text>
        </span>
      )}
      {underWay && (
        // A season under way shows how far along it is, and nothing about who is ahead.
        <button className="under-way" onClick={() => goSeason(s.n)} tabIndex={-1} aria-label={`Season ${s.n}: seen ${watch.ep} of ${watch.total} episodes`}>
          <span className="under-way-bar" aria-hidden>
            {Array.from({ length: watch.total }, (_, i) => (
              <i key={i} data-on={i < watch.ep} />
            ))}
          </span>
          <span className="under-way-text">
            <Text size="2" weight="medium" as="span">
              Episode {watch.ep} of {watch.total}
            </Text>
            <Text size="2" as="span" className="results-link">
              Standings
              <ChevronRightIcon />
            </Text>
          </span>
        </button>
      )}
      {seen && (
        <button className="winners" onClick={() => goSeason(s.n)} tabIndex={-1} aria-label={`Season ${s.n} winners: ${s.winner.name}`}>
          <span className="winner-block">
            <span className="heads" data-count={s.winner.heads}>
              {Array.from({ length: s.winner.heads }, (_, i) => (
                <img key={i} src={headUrl(s.winner.id, i + 1)} alt="" loading="lazy" width={44} height={44} />
              ))}
            </span>
            <Text size="2" weight="medium" as="span">
              {s.winner.name}
            </Text>
          </span>
          <span className="winner-more">
            <Text size="1" color="gray" as="span" className="winner-caption">
              Winners
            </Text>
            <Text size="2" as="span" className="results-link">
              Results
              <ChevronRightIcon />
            </Text>
          </span>
        </button>
      )}
    </motion.li>
  )
}
