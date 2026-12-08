/** Sign-in, kept behind one interface so the provider can be swapped. */
export interface AuthClient {
  readonly kind: 'supabase' | 'local'
  /** The current access token, refreshed if needed. Null when signed out. */
  getToken(): Promise<string | null>
  /** Calls back now and whenever someone signs in or out. Returns "stop". */
  subscribe(listener: (signedIn: boolean) => void): () => void
  signIn(email: string, password: string): Promise<void>
  /** Creates a login. Resolves to true when the person must confirm their email first. */
  signUp(email: string, password: string): Promise<boolean>
  changePassword(password: string): Promise<void>
  signOut(): Promise<void>
}

export class AuthError extends Error {}
