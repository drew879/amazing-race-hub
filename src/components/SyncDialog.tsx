import { useState } from 'react'
import { Badge, Button, Callout, Dialog, Flex, Link, Text, TextField } from '@radix-ui/themes'
import { CheckCircledIcon, InfoCircledIcon, LockClosedIcon, MobileIcon } from '@radix-ui/react-icons'
import { REPO, useSeen } from '../lib/seen'

export function SyncDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { mode, save, connect, disconnect } = useSeen()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true)
    setError(null)
    const problem = await connect(token)
    setBusy(false)
    if (problem) setError(problem)
    else setToken('')
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content maxWidth="440px">
        <Dialog.Title>Seen list</Dialog.Title>

        {mode === 'editor' && (
          <Flex direction="column" gap="3">
            <Callout.Root color="green" variant="surface">
              <Callout.Icon>
                <CheckCircledIcon />
              </Callout.Icon>
              <Callout.Text>
                This device saves to the shared list. Changes show up for everyone.
                {save === 'error' && ' The last change did not save, so try it again.'}
              </Callout.Text>
            </Callout.Root>
            <Flex justify="between" gap="3" mt="2">
              <Button variant="soft" color="gray" onClick={disconnect}>
                Remove token from this device
              </Button>
              <Dialog.Close>
                <Button>Done</Button>
              </Dialog.Close>
            </Flex>
          </Flex>
        )}

        {mode === 'viewer' && (
          <Flex direction="column" gap="3">
            <Callout.Root variant="surface">
              <Callout.Icon>
                <LockClosedIcon />
              </Callout.Icon>
              <Callout.Text>This device shows the shared list. Add the access token to change it from here.</Callout.Text>
            </Callout.Root>
            <Text size="2" color="gray">
              One-time setup: on GitHub, create a fine-grained token that can reach only{' '}
              <Badge variant="soft" color="gray">
                {REPO}
              </Badge>{' '}
              with Contents set to read and write, then paste it below. It stays in this browser.{' '}
              <Link href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
                Create a token
              </Link>
            </Text>
            <TextField.Root
              type="password"
              placeholder="github_pat_…"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              autoComplete="off"
              aria-label="Access token"
            />
            {error && (
              <Text size="2" color="red">
                {error}
              </Text>
            )}
            <Flex justify="end" gap="3" mt="1">
              <Dialog.Close>
                <Button variant="soft" color="gray">
                  Close
                </Button>
              </Dialog.Close>
              <Button onClick={submit} loading={busy} disabled={!token.trim()}>
                Connect
              </Button>
            </Flex>
          </Flex>
        )}

        {(mode === 'local' || mode === 'loading') && (
          <Flex direction="column" gap="3">
            <Callout.Root color="gray" variant="surface">
              <Callout.Icon>{mode === 'local' ? <MobileIcon /> : <InfoCircledIcon />}</Callout.Icon>
              <Callout.Text>
                {mode === 'local'
                  ? 'The shared list could not be reached, so changes are saved on this device only for now.'
                  : 'Checking the shared list…'}
              </Callout.Text>
            </Callout.Root>
            <Flex justify="end">
              <Dialog.Close>
                <Button>Done</Button>
              </Dialog.Close>
            </Flex>
          </Flex>
        )}
      </Dialog.Content>
    </Dialog.Root>
  )
}
