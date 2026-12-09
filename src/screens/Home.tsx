import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate } from '@tanstack/react-router'
import { api, unwrap } from '../api/client'
import { useMe, useMemberships } from '../app/store'
import { useAuth } from '../auth/context'
import { forgetInviteCode, savedInviteCode } from '../lib/invite'
import { ROLE_LABEL } from '../lib/roles'
import { useToast } from '../ui/toast'
import { Button, Card, Empty, ErrorNote, Spinner, TextField } from '../ui/kit'

/** Where "/" goes: to the person's store, or to their invitations if they have none. */
export function Home() {
  const memberships = useMemberships()
  if (memberships.isPending) return <Spinner />
  if (memberships.isError) {
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorNote error={memberships.error} onRetry={() => void memberships.refetch()} />
      </div>
    )
  }
  const first = memberships.data[0]
  if (!first) return <Invitations />
  return first.role === 'delivery' ? (
    <Navigate to="/s/$storeId/deliveries" params={{ storeId: first.store_id }} replace />
  ) : (
    <Navigate to="/s/$storeId/overview" params={{ storeId: first.store_id }} replace />
  )
}

function Invitations() {
  const { auth } = useAuth()
  const me = useMe()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [code, setCode] = useState(savedInviteCode)
  const invitations = useQuery({
    queryKey: ['my-invitations'],
    queryFn: () => unwrap(api.GET('/v1/me/invitations')),
  })
  const accept = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.POST('/v1/me/invitations/{invitation_id}/accept', {
          params: { path: { invitation_id: id } },
          body: { code: code.trim() },
        }),
      ),
    onSuccess: () => {
      forgetInviteCode()
      return queryClient.invalidateQueries({ queryKey: ['memberships'] })
    },
    onError: toast.failed,
  })

  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <img src="/brand/logo_mark.png" alt="" className="mx-auto size-16" />
      <h1 className="text-center text-2xl font-bold">Join a store</h1>
      <Card>
        {invitations.isPending ? (
          <Spinner />
        ) : invitations.isError ? (
          <div className="p-4">
            <ErrorNote error={invitations.error} onRetry={() => void invitations.refetch()} />
          </div>
        ) : invitations.data.length === 0 ? (
          <Empty title="No invitations yet">
            Ask the store's owner to invite{' '}
            <strong>{me.data?.email ?? 'the email address you signed in with'}</strong>, then come
            back here.
          </Empty>
        ) : (
          <>
            <div className="p-4 pb-0">
              <TextField
                label="Invitation code"
                hint="From the link or message the person who invited you sent."
                autoComplete="off"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </div>
            <ul className="divide-y divide-line">
              {invitations.data.map((invitation) => (
                <li key={invitation.id} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold">{invitation.store_name}</p>
                    <p className="text-sm text-muted">As {ROLE_LABEL[invitation.role]}</p>
                  </div>
                  <Button
                    variant="primary"
                    busy={accept.isPending && accept.variables === invitation.id}
                    disabled={!code.trim()}
                    onClick={() => accept.mutate(invitation.id)}
                  >
                    Accept
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <div className="flex justify-center gap-2">
        <Button onClick={() => void invitations.refetch()}>Check again</Button>
        <Button variant="ghost" onClick={() => void auth.signOut()}>
          Sign out
        </Button>
      </div>
    </main>
  )
}
