import { createClient } from '@supabase/supabase-js'
import { msg } from '../i18n'
import { AuthError, type AuthClient } from './types'

/** Supabase's own wording, in words staff understand. */
function explain(message: string): string {
  if (/invalid login credentials/i.test(message)) return msg('Wrong mobile number or password.')
  if (/token has expired or is invalid|otp.*(expired|invalid)/i.test(message)) {
    return msg('That code is wrong or has expired. Ask for a new one.')
  }
  if (/only request this after|rate limit/i.test(message)) {
    return msg('Too many codes asked for. Wait a minute, then try again.')
  }
  if (/sms|sending/i.test(message)) {
    return msg('The code could not be sent to this number. Try again later.')
  }
  return message
}

/** Sign-in through Supabase Auth, by mobile number. The API only ever sees the access token. */
export function supabaseAuth(url: string, key: string): AuthClient {
  const { auth } = createClient(url, key)
  const listeners = new Set<(signedIn: boolean) => void>()
  let signedIn: boolean | null = null
  let recovering = false
  const tell = () => {
    if (signedIn !== null) listeners.forEach((listener) => listener(signedIn === true))
  }
  auth.onAuthStateChange((_event, session) => {
    if (session === null) recovering = false
    signedIn = session !== null
    tell()
  })

  function check(error: { message: string } | null): void {
    if (error) throw new AuthError(explain(error.message))
  }

  return {
    kind: 'supabase',
    async getToken() {
      const { data } = await auth.getSession()
      return data.session?.access_token ?? null
    },
    subscribe(listener) {
      listeners.add(listener)
      if (signedIn !== null) listener(signedIn)
      return () => listeners.delete(listener)
    },
    async signIn(phone, password) {
      check((await auth.signInWithPassword({ phone, password })).error)
    },
    async sendCode(phone) {
      check((await auth.signInWithOtp({ phone })).error)
    },
    async verifyCode(phone, code, forReset = false) {
      // Set first: signing in tells the listeners, who ask straight away.
      recovering = forReset
      const { error } = await auth.verifyOtp({ phone, token: code.trim(), type: 'sms' })
      if (error) recovering = false
      check(error)
    },
    async changePassword(password) {
      check((await auth.updateUser({ password })).error)
      recovering = false
      tell()
    },
    isRecovering: () => recovering,
    async signOut() {
      check((await auth.signOut()).error)
    },
  }
}
