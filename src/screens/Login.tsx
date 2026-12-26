import { useEffect, useState, type SyntheticEvent } from 'react'
import { useAuth } from '../auth/context'
import { t } from '../i18n'
import { indiaMobile, showPhone } from '../lib/phone'
import { LanguageSwitch } from '../ui/LanguageSwitch'
import { Button, Card, TextField } from '../ui/kit'

/**
 * How a person signs in: an SMS code (everyone, and how a login is made), a
 * password (owners and managers who set one from the menu), or an SMS code to
 * set a new password they forgot.
 */
type Way = 'code' | 'password' | 'reset'

/** Seconds before another code can be asked for. */
const RESEND_AFTER = 60

export function Login() {
  const { auth } = useAuth()
  if (auth.kind === 'local') return <DevLogin />
  return <PhoneLogin />
}

function PhoneLogin() {
  const { auth } = useAuth()
  const [way, setWay] = useState<Way>('code')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  // The number a code was sent to; null until one is sent.
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [wait, setWait] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  function choose(next: Way) {
    setWay(next)
    setSentTo(null)
    setCode('')
    setPassword('')
    setError(null)
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (caught) {
      setError(caught instanceof Error ? t(caught.message) : t('Could not sign in.'))
    } finally {
      setBusy(false)
    }
  }

  async function sendCode(to: string) {
    await auth.sendCode(to)
    setSentTo(to)
    setCode('')
    setWait(RESEND_AFTER)
  }

  function submit(event: SyntheticEvent) {
    event.preventDefault()
    const mobile = indiaMobile(phone)
    if (!mobile) {
      setError(t('Type a 10-digit mobile number.'))
      return
    }
    if (way === 'password') {
      void run(() => auth.signIn(mobile, password))
    } else if (sentTo === null) {
      void run(() => sendCode(mobile))
    } else {
      void run(() => auth.verifyCode(sentTo, code, way === 'reset'))
    }
  }

  const title =
    way === 'reset'
      ? t('Forgot password')
      : way === 'password'
        ? t('Sign in with password')
        : t('Shop dashboard')

  return (
    <Frame title={title}>
      <form onSubmit={submit} className="mt-6 space-y-3">
        {way === 'reset' && sentTo === null && (
          <p className="text-sm text-muted">
            {t('We will text a code to your number. After signing in, you set a new password.')}
          </p>
        )}
        {sentTo === null ? (
          <TextField
            label={t('Mobile number')}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="98765 43210"
            required
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        ) : (
          <>
            <p className="text-sm text-muted">
              {t('We sent a 6-digit code to {phone}.', { phone: showPhone(sentTo) })}{' '}
              <button
                type="button"
                className="font-semibold text-teal hover:underline"
                onClick={() => choose(way)}
              >
                {t('Change number')}
              </button>
            </p>
            <TextField
              label={t('Code')}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
            />
          </>
        )}
        {way === 'password' && (
          <TextField
            label={t('Password')}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" busy={busy} className="w-full">
          {way === 'password' ? t('Sign in') : sentTo === null ? t('Send code') : t('Sign in')}
        </Button>
        {sentTo !== null && (
          <Button
            className="w-full"
            disabled={wait > 0 || busy}
            onClick={() => void run(() => sendCode(sentTo))}
          >
            {wait > 0
              ? t('Send the code again in {seconds}s', { seconds: wait })
              : t('Send the code again')}
          </Button>
        )}
      </form>
      <div className="mt-4 space-y-1 text-center text-sm">
        {way === 'code' ? (
          <LinkButton onClick={() => choose('password')}>
            {t('Owner or manager? Sign in with password')}
          </LinkButton>
        ) : (
          <LinkButton onClick={() => choose('code')}>{t('Sign in with an SMS code')}</LinkButton>
        )}
        {way === 'password' && (
          <LinkButton onClick={() => choose('reset')}>{t('Forgot password?')}</LinkButton>
        )}
      </div>
    </Frame>
  )
}

/** Local development: a token from `npm run dev:token` instead of a real login. */
function DevLogin() {
  const { auth } = useAuth()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: SyntheticEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await auth.signIn('', token)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign in.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Frame title={t('Shop dashboard')}>
      <form onSubmit={submit} className="mt-6 space-y-3">
        <TextField
          label="Development token"
          type="password"
          required
          hint="From `npm run dev:token -- <user>`. Local development only."
          value={token}
          onChange={(event) => setToken(event.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" busy={busy} className="w-full">
          {t('Sign in')}
        </Button>
      </form>
    </Frame>
  )
}

function Frame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm p-6">
        <LanguageSwitch className="ml-auto w-fit" />
        <img src="/brand/lockup_vertical.png" alt="SAT MART" className="mx-auto h-44" />
        <h1 className="mt-2 text-center text-lg font-bold">{title}</h1>
        {children}
      </Card>
    </main>
  )
}

function LinkButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className="block w-full font-semibold text-teal hover:underline"
      onClick={onClick}
    >
      {children}
    </button>
  )
}
