import { AuthError, type AuthClient } from './types'

const KEY = 'satmart.test-token'
const notHere = () => Promise.reject(new AuthError('Not available in the browser tests.'))

/**
 * Local testing and the browser tests only (VITE_AUTH_MODE=test): "signs in" with a token
 * the tests make (e2e/support.ts), as nobody can receive SMS codes there.
 * Never in `npm run dev` or a build (see `auth/index.ts`, vite.config.ts).
 */
export function testAuth(storage: Storage = localStorage): AuthClient {
  const listeners = new Set<(signedIn: boolean) => void>()
  const tell = () => listeners.forEach((listener) => listener(storage.getItem(KEY) !== null))

  return {
    kind: 'test',
    getToken: () => Promise.resolve(storage.getItem(KEY)),
    subscribe(listener) {
      listeners.add(listener)
      listener(storage.getItem(KEY) !== null)
      return () => listeners.delete(listener)
    },
    signIn(_phone, token) {
      if (token.split('.').length !== 3) {
        return Promise.reject(new AuthError('Paste a test token.'))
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
