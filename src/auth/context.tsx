import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import type { AuthClient } from './types'

type State = {
  auth: AuthClient
  /** null until the provider has said whether someone is signed in. */
  signedIn: boolean | null
  /** Signed in from a reset link, and no new password set yet. */
  recovering: boolean
}

const Context = createContext<State | null>(null)

export function AuthProvider({ auth, children }: { auth: AuthClient; children: ReactNode }) {
  const [state, setState] = useState<Omit<State, 'auth'>>({ signedIn: null, recovering: false })
  useEffect(
    () =>
      auth.subscribe((signedIn) =>
        setState({ signedIn, recovering: signedIn && auth.isRecovering() }),
      ),
    [auth],
  )
  return <Context value={{ auth, ...state }}>{children}</Context>
}

export function useAuth(): State {
  const state = use(Context)
  if (!state) throw new Error('useAuth needs an <AuthProvider>')
  return state
}
