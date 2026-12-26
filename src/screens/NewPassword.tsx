import { useState, type SyntheticEvent } from 'react'
import { useAuth } from '../auth/context'
import { t } from '../i18n'
import { LanguageSwitch } from '../ui/LanguageSwitch'
import { Button, Card, TextField } from '../ui/kit'

/** Shown after signing in with a texted code because the password was forgotten. */
export function NewPassword() {
  const { auth } = useAuth()
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mismatch = again !== '' && again !== password

  async function submit(event: SyntheticEvent) {
    event.preventDefault()
    if (password !== again) return
    setBusy(true)
    setError(null)
    try {
      // Once saved, the dashboard opens by itself.
      await auth.changePassword(password)
    } catch (caught) {
      setError(caught instanceof Error ? t(caught.message) : t('Could not save the password.'))
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm p-6">
        <LanguageSwitch className="ml-auto w-fit" />
        <img src="/brand/lockup_vertical.png" alt="SAT MART" className="mx-auto h-44" />
        <h1 className="mt-2 text-center text-lg font-bold">{t('Set a new password')}</h1>
        <form onSubmit={submit} className="mt-6 space-y-3">
          <TextField
            label={t('New password')}
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            hint={t('At least 8 characters.')}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <TextField
            label={t('Type it again')}
            type="password"
            autoComplete="new-password"
            required
            error={mismatch ? t('The two do not match.') : null}
            value={again}
            onChange={(event) => setAgain(event.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            busy={busy}
            disabled={mismatch}
            className="w-full"
          >
            {t('Save password')}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-muted">
          <button
            type="button"
            className="font-semibold text-teal hover:underline"
            onClick={() => void auth.signOut()}
          >
            {t('Cancel and sign out')}
          </button>
        </p>
      </Card>
    </main>
  )
}
