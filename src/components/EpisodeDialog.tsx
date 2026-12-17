import { useEffect, useState } from 'react'
import { Button, Dialog, Flex, Text } from '@radix-ui/themes'
import { episodesOf, type Watch } from '../data/episodes'

type Props = {
  n: number
  watch: Watch
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (episodes: number) => void
}

/** Sets how many episodes of a season have been seen. Nothing changes until Save, so a stray tap reveals nothing. */
export function EpisodeDialog({ n, watch, open, onOpenChange, onSave }: Props) {
  const eps = episodesOf(n)
  const total = eps.length
  const [pick, setPick] = useState(watch.ep)
  useEffect(() => {
    if (open) setPick(watch.ep)
  }, [open, watch.ep])

  const episode = pick > 0 ? eps[pick - 1] : null
  const summary =
    pick === 0
      ? 'No episodes seen. The teams show in a shuffled order, with no results.'
      : pick === total
        ? 'The whole season. Every team shows by finishing place, and the full replay opens up.'
        : `Standings and the replay run through episode ${pick}.${episode?.mid !== undefined ? ' It ends partway through a leg.' : ''}`

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content maxWidth="420px" aria-describedby={undefined}>
        <Dialog.Title mb="1">Season {n} episodes</Dialog.Title>
        <Text as="p" size="2" color="gray">
          Tap the last episode you have seen.
        </Text>

        <div className="ep-grid" role="group" aria-label="Last episode seen">
          {eps.map((_, i) => {
            const k = i + 1
            return (
              <button
                key={k}
                className="ep-chip"
                data-on={k <= pick}
                data-last={k === pick}
                aria-pressed={k === pick}
                aria-label={`Episode ${k}`}
                // Tapping the chosen episode again steps back one.
                onClick={() => setPick(k === pick ? k - 1 : k)}
              >
                {k}
              </button>
            )
          })}
        </div>

        <div className="ep-summary" aria-live="polite">
          <Text as="div" size="2" weight="medium">
            {pick === 0 ? 'Not started' : `Episode ${pick} of ${total}`}
            {episode && (
              <Text color="gray" weight="regular">
                {' '}
                · {episode.t}
              </Text>
            )}
          </Text>
          <Text as="div" size="2" color="gray" mt="1">
            {summary}
          </Text>
        </div>

        <Flex gap="3" mt="4" justify="between" align="center">
          <Button variant="ghost" color="gray" disabled={pick === 0} onClick={() => setPick(0)}>
            Clear
          </Button>
          <Flex gap="3">
            <Dialog.Close>
              <Button variant="soft" color="gray">
                Cancel
              </Button>
            </Dialog.Close>
            <Button
              disabled={pick === watch.ep}
              onClick={() => {
                onSave(pick)
                onOpenChange(false)
              }}
            >
              Save
            </Button>
          </Flex>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  )
}
