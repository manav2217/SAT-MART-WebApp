import { AuthError, type AuthClient } from './types'

const KEY = 'satmart.dev-token'
const notHere = () => Promise.reject(new AuthError('Not available with development sign-in.'))

/**
 * Development only: "signs in" with a token made by `npm run dev:token`, for
 * working against the local API without a Supabase project. The token goes in
 * the password field. Never part of a production build (see `auth/index.ts`).
 */
export function localAuth(storage: Storage = localStorage): AuthClient {
  const listeners = new Set<(signedIn: boolean) => void>()
  const tell = () => listeners.forEach((listener) => listener(storage.getItem(KEY) !== null))

  return {
    kind: 'local',
    getToken: () => Promise.resolve(storage.getItem(KEY)),
    subscribe(listener) {
      listeners.add(listener)
      listener(storage.getItem(KEY) !== null)
      return () => listeners.delete(listener)
    },
    signIn(_phone, token) {
      if (token.split('.').length !== 3) {
        return Promise.reject(new AuthError('Paste a token from `npm run dev:token`.'))
      }
      storage.setItem(KEY, token.trim())
      tell()
      return Promise.resolve()
    },
    sendCode: notHere,
    verifyCode: notHere,
    changePassword: notHere,
    isRecovering: () => false,
    signOut() {
      storage.removeItem(KEY)
      tell()
      return Promise.resolve()
    },
  }
}
