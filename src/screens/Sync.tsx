import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, KeyRound, RefreshCw } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import { useStaff } from '../app/shop'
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
import { msg, t } from '../i18n'

const STATUS = {
  ok: { tone: 'good', label: msg('Worked') },
  error: { tone: 'bad', label: msg('Failed') },
  running: { tone: 'info', label: msg('Running') },
} as const

export function Sync() {
  const staff = useStaff()
  const runs = useQuery({
    queryKey: ['shop', 'sync-runs'],
    queryFn: () =>
      unwrap(
        api.GET('/v1/admin/sync-runs', {
          params: { query: { limit: 30 } },
        }),
      ),
  })

  return (
    <>
      <PageHeader
        title={t('Sync')}
        subtitle={t('The shop computer sends items, prices and stock from the billing software.')}
      >
        <Button busy={runs.isFetching} onClick={() => void runs.refetch()}>
          <RefreshCw className="size-4" aria-hidden /> {t('Refresh')}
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
          <Empty title={t('No sync has run yet')}>
            {t('Set up the sync program on the shop computer with a key from below.')}
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-4 py-2 font-semibold">{t('Started')}</th>
                  <th className="px-4 py-2 font-semibold">{t('Result')}</th>
                  <th className="px-4 py-2 text-right font-semibold">{t('Items sent')}</th>
                  <th className="px-4 py-2 text-right font-semibold">{t('New')}</th>
                  <th className="px-4 py-2 text-right font-semibold">{t('No longer sold')}</th>
                  <th className="px-4 py-2 font-semibold">{t('Message')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {runs.data.map((run) => (
                  <tr key={run.id}>
                    <td className="px-4 py-2 whitespace-nowrap">{when(run.started_at)}</td>
                    <td className="px-4 py-2">
                      <Badge tone={STATUS[run.status].tone}>{t(STATUS[run.status].label)}</Badge>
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
      {staff.can('agent-keys') && <AgentKeys />}
    </>
  )
}

function AgentKeys() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [fresh, setFresh] = useState<string | null>(null)
  const key = ['shop', 'agent-keys']
  const keys = useQuery({
    queryKey: key,
    queryFn: () => unwrap(api.GET('/v1/admin/agent-keys')),
  })
  const revoke = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/v1/admin/agent-keys/{key_id}', {
          params: { path: { key_id: id } },
        }),
      ),
    onSuccess: () => {
      toast.done(t('Key switched off'))
      return queryClient.invalidateQueries({ queryKey: key })
    },
    onError: toast.failed,
  })

  return (
    <>
      <div className="mb-2 mt-6 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t('Keys for the shop computer')}</h2>
        <Button onClick={() => setCreating(true)}>
          <KeyRound className="size-4" aria-hidden /> {t('New key')}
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
          <Empty title={t('No keys yet')} />
        ) : (
          <ul className="divide-y divide-line">
            {keys.data.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{row.name}</span>
                  <span className="block text-xs text-muted">
                    <code>{row.prefix}…</code> ·{' '}
                    {row.last_used_at
                      ? t('last used {when}', { when: ago(row.last_used_at) })
                      : t('never used')}
                  </span>
                </span>
                {row.revoked_at ? (
                  <Badge tone="bad">{t('Switched off')}</Badge>
                ) : (
                  <Button
                    variant="danger"
                    busy={revoke.isPending && revoke.variables === row.id}
                    onClick={() => {
                      if (
                        window.confirm(
                          t('Switch off "{name}"? Syncs using it will stop working.', {
                            name: row.name,
                          }),
                        )
                      ) {
                        revoke.mutate(row.id)
                      }
                    }}
                  >
                    {t('Switch off')}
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
        <Dialog title={t('Copy this key now')} onClose={() => setFresh(null)}>
          <p className="text-sm text-muted">
            {t(
              "It is shown only this once. Put it in the sync program's settings on the shop computer.",
            )}
          </p>
          <code className="mt-3 block break-all rounded-lg bg-pearl p-3 text-sm">{fresh}</code>
          <DialogActions>
            <Button
              onClick={() =>
                void navigator.clipboard.writeText(fresh).then(
                  () => toast.done(t('Copied')),
                  () =>
                    toast.failed(
                      new Error(t('Could not copy. Select the key and copy it by hand.')),
                    ),
                )
              }
            >
              <Copy className="size-4" aria-hidden /> {t('Copy')}
            </Button>
            <Button variant="primary" onClick={() => setFresh(null)}>
              {t('I have saved it')}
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
  const toast = useToast()
  const [name, setName] = useState('Shop PC')
  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/v1/admin/agent-keys', {
          body: { name: name.trim() },
        }),
      ),
    onSuccess: (created) => onCreated(created.key),
    onError: toast.failed,
  })
  return (
    <Dialog title={t('New key')} onClose={onClose}>
      <form
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          create.mutate()
        }}
      >
        <TextField
          label={t('What is it for?')}
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <DialogActions>
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" busy={create.isPending}>
            {t('Create key')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
