/** Settings baked in at build time (VITE_* variables). See the README. */

const env = import.meta.env

/** `test`: only the automated browser tests (playwright.config.ts) use it. */
export type AuthMode = 'supabase' | 'test'

export const config = {
  /** Empty: same origin, which the dev server passes on to the local API. */
  apiUrl: ((env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, ''),
  authMode: ((env.VITE_AUTH_MODE as string | undefined) ?? 'supabase') as AuthMode,
  supabaseUrl: env.VITE_SUPABASE_URL as string | undefined,
  supabaseKey: env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
  appVersion: (env.VITE_APP_VERSION as string | undefined) ?? 'dev',
}
