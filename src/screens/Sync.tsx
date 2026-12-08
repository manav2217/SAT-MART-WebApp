import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, KeyRound, RefreshCw } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import { useStore } from '../app/store'
import { ago, when } from '../lib/format'
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogActions,
  Empty,
  ErrorNote,
  PageHeader,
  Spinner,
  TextField,
} from '../ui/kit'
import { useToast } from '../ui/toast'

const STATUS = {
  ok: { tone: 'good', label: 'Worked' },
  error: { tone: 'bad', label: 'Failed' },
  running: { tone: 'info', label: 'Running' },
} as const

export function Sync() {
  const store = useStore()
  const { storeId } = store
  const runs = useQuery({
    queryKey: ['store', storeId, 'sync-runs'],
    queryFn: () =>
      unwrap(
        api.GET('/v1/admin/stores/{store_id}/sync-runs', {
          params: { path: { store_id: storeId }, query: { limit: 30 } },
        }),
      ),
  })

  return (
    <>
      <PageHeader
        title="Sync"
        subtitle="The shop computer sends items, prices and stock from the billing software."
      >
        <Button busy={runs.isFetching} onClick={() => void runs.refetch()}>
          <RefreshCw className="size-4" aria-hidden /> Refresh
        </Button>
      </PageHeader>
      <Card>
        {runs.isPending ? (
          <Spinner />
        ) : runs.isError ? (
          <div className="p-4">
            <ErrorNote error={runs.error} onRetry={() => void runs.refetch()} />
          </div>
        ) : runs.data.length === 0 ? (
          <Empty title="No sync has run yet">
            Set up the sync program on the shop computer with a key from below.
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-4 py-2 font-semibold">Started</th>
                  <th className="px-4 py-2 font-semibold">Result</th>
                  <th className="px-4 py-2 text-right font-semibold">Items sent</th>
                  <th className="px-4 py-2 text-right font-semibold">New</th>
                  <th className="px-4 py-2 text-right font-semibold">No longer sold</th>
                  <th className="px-4 py-2 font-semibold">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {runs.data.map((run) => (
                  <tr key={run.id}>
                    <td className="px-4 py-2 whitespace-nowrap">{when(run.started_at)}</td>
                    <td className="px-4 py-2">
                      <Badge tone={STATUS[run.status].tone}>{STATUS[run.status].label}</Badge>
                    </td>
                    <td className="px-4 py-2 text-right">{run.items_upserted}</td>
                    <td className="px-4 py-2 text-right">{run.items_created}</td>
                    <td className="px-4 py-2 text-right">{run.items_discontinued}</td>
                    <td className="px-4 py-2 text-muted">{run.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {store.can('agent-keys') && <AgentKeys />}
    </>
  )
}

function AgentKeys() {
  const { storeId } = useStore()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [fresh, setFresh] = useState<string | null>(null)
  const key = ['store', storeId, 'agent-keys']
  const keys = useQuery({
    queryKey: key,
    queryFn: () =>
      unwrap(
        api.GET('/v1/admin/stores/{store_id}/agent-keys', {
          params: { path: { store_id: storeId } },
        }),
      ),
  })
  const revoke = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/v1/admin/stores/{store_id}/agent-keys/{key_id}', {
          params: { path: { store_id: storeId, key_id: id } },
        }),
      ),
    onSuccess: () => {
      toast.done('Key switched off')
      return queryClient.invalidateQueries({ queryKey: key })
    },
    onError: toast.failed,
  })

  return (
    <>
      <div className="mb-2 mt-6 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Keys for the shop computer</h2>
        <Button onClick={() => setCreating(true)}>
          <KeyRound className="size-4" aria-hidden /> New key
        </Button>
      </div>
      <Card>
        {keys.isPending ? (
          <Spinner />
        ) : keys.isError ? (
          <div className="p-4">
            <ErrorNote error={keys.error} onRetry={() => void keys.refetch()} />
          </div>
        ) : keys.data.length === 0 ? (
          <Empty title="No keys yet" />
        ) : (
          <ul className="divide-y divide-line">
            {keys.data.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{row.name}</span>
                  <span className="block text-xs text-muted">
                    <code>{row.prefix}…</code> ·{' '}
                    {row.last_used_at ? `last used ${ago(row.last_used_at)}` : 'never used'}
                  </span>
                </span>
                {row.revoked_at ? (
                  <Badge tone="bad">Switched off</Badge>
                ) : (
                  <Button
                    variant="danger"
                    busy={revoke.isPending && revoke.variables === row.id}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Switch off "${row.name}"? Syncs using it will stop working.`,
                        )
                      ) {
                        revoke.mutate(row.id)
                      }
                    }}
                  >
                    Switch off
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {creating && (
        <NewKeyDialog
          onClose={() => setCreating(false)}
          onCreated={(value) => {
            setCreating(false)
            setFresh(value)
            void queryClient.invalidateQueries({ queryKey: key })
          }}
        />
      )}
      {fresh && (
        <Dialog title="Copy this key now" onClose={() => setFresh(null)}>
          <p className="text-sm text-muted">
            It is shown only this once. Put it in the sync program's settings on the shop computer.
          </p>
          <code className="mt-3 block break-all rounded-lg bg-pearl p-3 text-sm">{fresh}</code>
          <DialogActions>
            <Button
              onClick={() =>
                void navigator.clipboard.writeText(fresh).then(
                  () => toast.done('Copied'),
                  () =>
                    toast.failed(new Error('Could not copy. Select the key and copy it by hand.')),
                )
              }
            >
              <Copy className="size-4" aria-hidden /> Copy
            </Button>
            <Button variant="primary" onClick={() => setFresh(null)}>
              I have saved it
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}

function NewKeyDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (key: string) => void
}) {
  const { storeId } = useStore()
  const toast = useToast()
  const [name, setName] = useState('Shop PC')
  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/v1/admin/stores/{store_id}/agent-keys', {
          params: { path: { store_id: storeId } },
          body: { name: name.trim() },
        }),
      ),
    onSuccess: (created) => onCreated(created.key),
    onError: toast.failed,
  })
  return (
    <Dialog title="New key" onClose={onClose}>
      <form
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          create.mutate()
        }}
      >
        <TextField
          label="What is it for?"
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={create.isPending}>
            Create key
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
