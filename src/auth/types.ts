/** Sign-in, kept behind one interface so the provider can be swapped. */
export interface AuthClient {
  readonly kind: 'supabase' | 'local'
  /** The current access token, refreshed if needed. Null when signed out. */
  getToken(): Promise<string | null>
  /** Calls back now and whenever someone signs in or out. Returns "stop". */
  subscribe(listener: (signedIn: boolean) => void): () => void
  /** Mobile number (+91…) and the password set from the menu. */
  signIn(phone: string, password: string): Promise<void>
  /** Texts a one-time code to the number. Makes a login if there is none yet. */
  sendCode(phone: string): Promise<void>
  /**
   * Signs in with the texted code. `forReset`: the person forgot their
   * password, so they are asked for a new one before anything else.
   */
  verifyCode(phone: string, code: string, forReset?: boolean): Promise<void>
  /** Sets or changes the signed-in person's password. */
  changePassword(password: string): Promise<void>
  /** True after signing in with a code to reset a forgotten password, until a new one is set. */
  isRecovering(): boolean
  signOut(): Promise<void>
}

export class AuthError extends Error {}
