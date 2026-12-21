import { useState, type SyntheticEvent } from 'react'
import { useAuth } from '../auth/context'
import { t } from '../i18n'
import { LanguageSwitch } from '../ui/LanguageSwitch'
import { Button, Card, TextField } from '../ui/kit'

export function Login() {
  const { auth } = useAuth()
  const local = auth.kind === 'local'
  const [creating, setCreating] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  async function submit(event: SyntheticEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setNote(null)
    try {
      if (creating) {
        const mustConfirm = await auth.signUp(email.trim(), password)
        if (mustConfirm) {
          setNote(t('Check your email and open the link we sent, then sign in here.'))
          setCreating(false)
        }
      } else {
        await auth.signIn(email.trim(), password)
      }
    } catch (caught) {
      setError(caught instanceof Error ? t(caught.message) : t('Could not sign in.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm p-6">
        <LanguageSwitch className="ml-auto w-fit" />
        <img src="/brand/lockup_vertical.png" alt="SAT MART" className="mx-auto h-44" />
        <h1 className="mt-2 text-center text-lg font-bold">{t('Shop dashboard')}</h1>
        <form onSubmit={submit} className="mt-6 space-y-3">
          {!local && (
            <TextField
              label={t('Email')}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
          <TextField
            label={local ? 'Development token' : t('Password')}
            type="password"
            autoComplete={creating ? 'new-password' : 'current-password'}
            required
            minLength={local ? undefined : 8}
            hint={
              local
                ? 'From `npm run dev:token -- <user>`. Local development only.'
                : creating
                  ? t('At least 8 characters.')
                  : undefined
            }
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {note && (
            <p role="status" className="rounded-lg bg-mint px-3 py-2 text-sm text-evergreen">
              {note}
            </p>
          )}
          <Button type="submit" variant="primary" busy={busy} className="w-full">
            {creating ? t('Create login') : t('Sign in')}
          </Button>
        </form>
        {!local && (
          <p className="mt-4 text-center text-sm text-muted">
            {creating ? t('Already have a login?') : t('Invited to the staff?')}{' '}
            <button
              type="button"
              className="font-semibold text-teal hover:underline"
              onClick={() => {
                setCreating(!creating)
                setError(null)
              }}
            >
              {creating ? t('Sign in') : t('Create your login')}
            </button>
          </p>
        )}
      </Card>
    </main>
  )
}
