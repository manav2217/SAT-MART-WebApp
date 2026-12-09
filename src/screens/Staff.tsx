import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import { useMe, useStore } from '../app/store'
import { when } from '../lib/format'
import { inviteLink } from '../lib/invite'
import { ROLE_HELP, ROLE_LABEL, type Role } from '../lib/roles'
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogActions,
  Empty,
  ErrorNote,
  PageHeader,
  SelectField,
  Spinner,
  TextField,
} from '../ui/kit'
import { useToast } from '../ui/toast'

const ROLES: Role[] = ['owner', 'manager', 'staff', 'delivery']

export function Staff() {
  const store = useStore()
  const { storeId } = store
  const me = useMe()
  const toast = useToast()
  const queryClient = useQueryClient()
  const manage = store.can('manage-members')
  const [inviting, setInviting] = useState(false)
  const path = { store_id: storeId }

  const members = useQuery({
    queryKey: ['store', storeId, 'members'],
    queryFn: () => unwrap(api.GET('/v1/admin/stores/{store_id}/members', { params: { path } })),
  })
  const invitations = useQuery({
    queryKey: ['store', storeId, 'invitations'],
    queryFn: () => unwrap(api.GET('/v1/admin/stores/{store_id}/invitations', { params: { path } })),
    enabled: manage,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['store', storeId, 'members'] })

  const changeRole = useMutation({
    mutationFn: (change: { userId: string; role: Role }) =>
      unwrap(
        api.PATCH('/v1/admin/stores/{store_id}/members/{user_id}', {
          params: { path: { ...path, user_id: change.userId } },
          body: { role: change.role },
        }),
      ),
    onSuccess: (member) => {
      toast.done(`Role changed to ${ROLE_LABEL[member.role]}`)
      return refresh()
    },
    onError: toast.failed,
  })
  const remove = useMutation({
    mutationFn: (userId: string) =>
      unwrap(
        api.DELETE('/v1/admin/stores/{store_id}/members/{user_id}', {
          params: { path: { ...path, user_id: userId } },
        }),
      ),
    onSuccess: () => {
      toast.done('Access removed')
      return refresh()
    },
    onError: toast.failed,
  })
  const cancel = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/v1/admin/stores/{store_id}/invitations/{invitation_id}', {
          params: { path: { ...path, invitation_id: id } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['store', storeId, 'invitations'] }),
    onError: toast.failed,
  })

  return (
    <>
      <PageHeader title="Staff" subtitle="Who can use this dashboard, and what they can do.">
        {manage && (
          <Button variant="primary" onClick={() => setInviting(true)}>
            <UserPlus className="size-4" aria-hidden /> Invite
          </Button>
        )}
      </PageHeader>

      <Card>
        {members.isPending ? (
          <Spinner />
        ) : members.isError ? (
          <div className="p-4">
            <ErrorNote error={members.error} onRetry={() => void members.refetch()} />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {members.data.map((member) => {
              const self = member.user_id === me.data?.id
              const name = member.full_name ?? member.email ?? member.phone ?? 'No name yet'
              return (
                <li key={member.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="flex size-10 items-center justify-center rounded-full bg-mint font-bold text-evergreen">
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {name} {self && <span className="text-muted">(you)</span>}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {[member.full_name ? member.email : null, member.phone]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  {manage && !self ? (
                    <>
                      <select
                        aria-label={`Role of ${name}`}
                        value={member.role}
                        disabled={changeRole.isPending}
                        onChange={(event) =>
                          changeRole.mutate({
                            userId: member.user_id,
                            role: event.target.value as Role,
                          })
                        }
                        className="h-9 rounded-full border border-line bg-white px-3 text-sm"
                      >
                        {ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABEL[role]}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="danger"
                        busy={remove.isPending && remove.variables === member.user_id}
                        onClick={() => {
                          if (
                            window.confirm(`Remove ${name}? They will lose access to this store.`)
                          ) {
                            remove.mutate(member.user_id)
                          }
                        }}
                      >
                        Remove
                      </Button>
                    </>
                  ) : (
                    <Badge tone="good">{ROLE_LABEL[member.role]}</Badge>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {manage && (
        <>
          <h2 className="mb-2 mt-6 text-lg font-bold">Waiting to join</h2>
          <Card>
            {invitations.isPending ? (
              <Spinner />
            ) : invitations.isError ? (
              <div className="p-4">
                <ErrorNote error={invitations.error} onRetry={() => void invitations.refetch()} />
              </div>
            ) : invitations.data.length === 0 ? (
              <Empty title="Nobody is waiting">
                Invite someone by email, then send them the link you get. They sign in with that
                address and accept.
              </Empty>
            ) : (
              <ul className="divide-y divide-line">
                {invitations.data.map((invitation) => (
                  <li key={invitation.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{invitation.email}</span>
                      <span className="block text-xs text-muted">
                        As {ROLE_LABEL[invitation.role]} · valid until {when(invitation.expires_at)}
                      </span>
                    </span>
                    <Button
                      busy={cancel.isPending && cancel.variables === invitation.id}
                      onClick={() => cancel.mutate(invitation.id)}
                    >
                      Cancel invitation
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
    </>
  )
}

function InviteDialog({ onClose }: { onClose: () => void }) {
  const { storeId } = useStore()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('staff')
  const [sent, setSent] = useState<{ email: string; link: string } | null>(null)
  const invite = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/v1/admin/stores/{store_id}/invitations', {
          params: { path: { store_id: storeId } },
          body: { email: email.trim(), role },
        }),
      ),
    onSuccess: async (invitation) => {
      await queryClient.invalidateQueries({ queryKey: ['store', storeId, 'invitations'] })
      setSent({ email: invitation.email, link: inviteLink(invitation.code, invitation.accept_url) })
    },
    onError: toast.failed,
  })
  if (sent) {
    return (
      <Dialog title="Send this link" onClose={onClose}>
        <div className="space-y-4">
          <p>
            Send this link to <strong>{sent.email}</strong>, for example on WhatsApp. They open it,
            sign in with that address and accept. It is shown only now; if it is lost, invite them
            again.
          </p>
          <TextField
            label="Invitation link"
            readOnly
            value={sent.link}
            onFocus={(e) => e.target.select()}
          />
          <DialogActions>
            <Button
              onClick={() =>
                void navigator.clipboard.writeText(sent.link).then(
                  () => toast.done('Link copied'),
                  () => toast.done('Select the link and copy it'),
                )
              }
            >
              Copy link
            </Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </DialogActions>
        </div>
      </Dialog>
    )
  }
  return (
    <Dialog title="Invite someone" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          invite.mutate()
        }}
      >
        <TextField
          label="Email"
          type="email"
          required
          hint="No email is sent. Next you get a link to send them; they sign in with this address."
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <SelectField
          label="Role"
          hint={ROLE_HELP[role]}
          value={role}
          onChange={(event) => setRole(event.target.value as Role)}
        >
          {ROLES.map((value) => (
            <option key={value} value={value}>
              {ROLE_LABEL[value]}
            </option>
          ))}
        </SelectField>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={invite.isPending}>
            Invite
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
