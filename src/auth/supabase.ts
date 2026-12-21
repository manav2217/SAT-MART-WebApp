import { createClient } from '@supabase/supabase-js'
import { msg } from '../i18n'
import { AuthError, type AuthClient } from './types'

/** Sign-in through Supabase Auth. The API only ever sees the access token. */
export function supabaseAuth(url: string, key: string): AuthClient {
  const { auth } = createClient(url, key)

  function check(error: { message: string } | null): void {
    if (!error) return
    const known = /invalid login credentials/i.test(error.message)
    throw new AuthError(known ? msg('Wrong email or password.') : error.message)
  }

  return {
    kind: 'supabase',
    async getToken() {
      const { data } = await auth.getSession()
      return data.session?.access_token ?? null
    },
    subscribe(listener) {
      const { data } = auth.onAuthStateChange((_event, session) => listener(session !== null))
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      check((await auth.signInWithPassword({ email, password })).error)
    },
    async signUp(email, password) {
      const { data, error } = await auth.signUp({ email, password })
      check(error)
      return data.session === null
    },
    async changePassword(password) {
      check((await auth.updateUser({ password })).error)
    },
    async signOut() {
      check((await auth.signOut()).error)
    },
  }
}
