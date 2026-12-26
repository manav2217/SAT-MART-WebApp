import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import { useMe, useStaff } from '../app/shop'
import { when } from '../lib/format'
import { inviteLink } from '../lib/invite'
import { indiaMobile, showPhone } from '../lib/phone'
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
import { t } from '../i18n'

const ROLES: Role[] = ['owner', 'manager', 'staff', 'delivery']

export function Staff() {
  const staff = useStaff()
  const me = useMe()
  const toast = useToast()
  const queryClient = useQueryClient()
  const manage = staff.can('manage-members')
  const [inviting, setInviting] = useState(false)

  const members = useQuery({
    queryKey: ['shop', 'members'],
    queryFn: () => unwrap(api.GET('/v1/admin/members')),
  })
  const invitations = useQuery({
    queryKey: ['shop', 'invitations'],
    queryFn: () => unwrap(api.GET('/v1/admin/invitations')),
    enabled: manage,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['shop', 'members'] })

  const changeRole = useMutation({
    mutationFn: (change: { userId: string; role: Role }) =>
      unwrap(
        api.PATCH('/v1/admin/members/{user_id}', {
          params: { path: { user_id: change.userId } },
          body: { role: change.role },
        }),
      ),
    onSuccess: (member) => {
      toast.done(t('Role changed to {role}', { role: t(ROLE_LABEL[member.role]) }))
      return refresh()
    },
    onError: toast.failed,
  })
  const remove = useMutation({
    mutationFn: (userId: string) =>
      unwrap(
        api.DELETE('/v1/admin/members/{user_id}', {
          params: { path: { user_id: userId } },
        }),
      ),
    onSuccess: () => {
      toast.done(t('Access removed'))
      return refresh()
    },
    onError: toast.failed,
  })
  const cancel = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/v1/admin/invitations/{invitation_id}', {
          params: { path: { invitation_id: id } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shop', 'invitations'] }),
    onError: toast.failed,
  })

  return (
    <>
      <PageHeader
        title={t('Staff')}
        subtitle={t('Who can use this dashboard, and what they can do.')}
      >
        {manage && (
          <Button variant="primary" onClick={() => setInviting(true)}>
            <UserPlus className="size-4" aria-hidden /> {t('Invite')}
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
              const phone = member.phone ? showPhone(member.phone) : null
              const name = member.full_name ?? phone ?? member.email ?? t('No name yet')
              return (
                <li key={member.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="flex size-10 items-center justify-center rounded-full bg-mint font-bold text-evergreen">
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {name} {self && <span className="text-muted">{t('(you)')}</span>}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {member.full_name ? phone : null}
                    </span>
                  </span>
                  {manage && !self ? (
                    <>
                      <select
                        aria-label={t('Role of {name}', { name })}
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
                            {t(ROLE_LABEL[role])}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="danger"
                        busy={remove.isPending && remove.variables === member.user_id}
                        onClick={() => {
                          if (
                            window.confirm(
                              t('Remove {name}? They will lose their staff access.', { name }),
                            )
                          ) {
                            remove.mutate(member.user_id)
                          }
                        }}
                      >
                        {t('Remove')}
                      </Button>
                    </>
                  ) : (
                    <Badge tone="good">{t(ROLE_LABEL[member.role])}</Badge>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {manage && (
        <>
          <h2 className="mb-2 mt-6 text-lg font-bold">{t('Waiting to join')}</h2>
          <Card>
            {invitations.isPending ? (
              <Spinner />
            ) : invitations.isError ? (
              <div className="p-4">
                <ErrorNote error={invitations.error} onRetry={() => void invitations.refetch()} />
              </div>
            ) : invitations.data.length === 0 ? (
              <Empty title={t('Nobody is waiting')}>
                {t(
                  'Invite someone by mobile number, then send them the link you get. They sign in with that number and accept.',
                )}
              </Empty>
            ) : (
              <ul className="divide-y divide-line">
                {invitations.data.map((invitation) => (
                  <li key={invitation.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {showPhone(invitation.phone)}
                      </span>
                      <span className="block text-xs text-muted">
                        {t('As {role} · valid until {when}', {
                          role: t(ROLE_LABEL[invitation.role]),
                          when: when(invitation.expires_at),
                        })}
                      </span>
                    </span>
                    <Button
                      busy={cancel.isPending && cancel.variables === invitation.id}
                      onClick={() => cancel.mutate(invitation.id)}
                    >
                      {t('Cancel invitation')}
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
  const toast = useToast()
  const queryClient = useQueryClient()
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<Role>('staff')
  const [sent, setSent] = useState<{ phone: string; link: string } | null>(null)
  const mobile = indiaMobile(phone)
  const invite = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/v1/admin/invitations', {
          body: { phone: mobile ?? phone, role },
        }),
      ),
    onSuccess: async (invitation) => {
      await queryClient.invalidateQueries({ queryKey: ['shop', 'invitations'] })
      setSent({ phone: invitation.phone, link: inviteLink(invitation.code, invitation.accept_url) })
    },
    onError: toast.failed,
  })
  if (sent) {
    return (
      <Dialog title={t('Send this link')} onClose={onClose}>
        <div className="space-y-4">
          <p>
            {t('Send this link to this person, for example on WhatsApp:')}{' '}
            <strong>{showPhone(sent.phone)}</strong>.{' '}
            {t(
              'They open it, sign in with that number and accept. It is shown only now; if it is lost, invite them again.',
            )}
          </p>
          <TextField
            label={t('Invitation link')}
            readOnly
            value={sent.link}
            onFocus={(e) => e.target.select()}
          />
          <DialogActions>
            <Button
              onClick={() =>
                void navigator.clipboard.writeText(sent.link).then(
                  () => toast.done(t('Link copied')),
                  () => toast.done(t('Select the link and copy it')),
                )
              }
            >
              {t('Copy link')}
            </Button>
            <Button variant="primary" onClick={onClose}>
              {t('Done')}
            </Button>
          </DialogActions>
        </div>
      </Dialog>
    )
  }
  return (
    <Dialog title={t('Invite someone')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          if (mobile) invite.mutate()
        }}
      >
        <TextField
          label={t('Mobile number')}
          type="tel"
          inputMode="tel"
          placeholder="98765 43210"
          required
          error={phone.trim() && !mobile ? t('Type a 10-digit mobile number.') : null}
          hint={t(
            'Nothing is sent. Next you get a link to send them; they sign in with this number.',
          )}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
        <SelectField
          label={t('Role')}
          hint={t(ROLE_HELP[role])}
          value={role}
          onChange={(event) => setRole(event.target.value as Role)}
        >
          {ROLES.map((value) => (
            <option key={value} value={value}>
              {t(ROLE_LABEL[value])}
            </option>
          ))}
        </SelectField>
        <DialogActions>
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" busy={invite.isPending}>
            {t('Invite')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
