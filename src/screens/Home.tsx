import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate } from '@tanstack/react-router'
import { api, unwrap } from '../api/client'
import { useMe, useStaffRole } from '../app/shop'
import { useAuth } from '../auth/context'
import { t } from '../i18n'
import { showPhone } from '../lib/phone'
import { LanguageSwitch } from '../ui/LanguageSwitch'
import { forgetInviteCode, savedInviteCode } from '../lib/invite'
import { ROLE_LABEL } from '../lib/roles'
import { useToast } from '../ui/toast'
import { Button, Card, Empty, ErrorNote, Spinner, TextField } from '../ui/kit'

/** Where "/" goes: to the dashboard for staff, or to their invitations for anyone else. */
export function Home() {
  const role = useStaffRole()
  if (role.isPending) return <Spinner />
  if (role.isError) {
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorNote error={role.error} onRetry={() => void role.refetch()} />
      </div>
    )
  }
  if (!role.data) return <Invitations />
  return <Navigate to={role.data.role === 'delivery' ? '/deliveries' : '/overview'} replace />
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
      return queryClient.invalidateQueries({ queryKey: ['staff-role'] })
    },
    onError: toast.failed,
  })

  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <LanguageSwitch className="ml-auto w-fit" />
      <img src="/brand/logo_mark.png" alt="" className="mx-auto size-16" />
      <h1 className="text-center text-2xl font-bold">{t('Join the staff')}</h1>
      <Card>
        {invitations.isPending ? (
          <Spinner />
        ) : invitations.isError ? (
          <div className="p-4">
            <ErrorNote error={invitations.error} onRetry={() => void invitations.refetch()} />
          </div>
        ) : invitations.data.length === 0 ? (
          <Empty title={t('No invitations yet')}>
            {t("Ask the shop's owner to invite this mobile number, then come back here:")}{' '}
            <strong>
              {me.data?.phone ? showPhone(me.data.phone) : t('the number you signed in with')}
            </strong>
          </Empty>
        ) : (
          <>
            <div className="p-4 pb-0">
              <TextField
                label={t('Invitation code')}
                hint={t('From the link or message the person who invited you sent.')}
                autoComplete="off"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </div>
            <ul className="divide-y divide-line">
              {invitations.data.map((invitation) => (
                <li key={invitation.id} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold">{invitation.shop_name}</p>
                    <p className="text-sm text-muted">
                      {t('As {role}', { role: t(ROLE_LABEL[invitation.role]) })}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    busy={accept.isPending && accept.variables === invitation.id}
                    disabled={!code.trim()}
                    onClick={() => accept.mutate(invitation.id)}
                  >
                    {t('Accept')}
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <div className="flex justify-center gap-2">
        <Button onClick={() => void invitations.refetch()}>{t('Check again')}</Button>
        <Button variant="ghost" onClick={() => void auth.signOut()}>
          {t('Sign out')}
        </Button>
      </div>
    </main>
  )
}
