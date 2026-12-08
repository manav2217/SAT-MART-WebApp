import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import type { AuthClient } from './types'

type State = { auth: AuthClient; signedIn: boolean | null }

const Context = createContext<State | null>(null)

export function AuthProvider({ auth, children }: { auth: AuthClient; children: ReactNode }) {
  // null until the provider has said whether someone is signed in.
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  useEffect(() => auth.subscribe(setSignedIn), [auth])
  return <Context value={{ auth, signedIn }}>{children}</Context>
}

export function useAuth(): State {
  const state = use(Context)
  if (!state) throw new Error('useAuth needs an <AuthProvider>')
  return state
}
