import { config } from '../config'
import { testAuth } from './test-tokens'
import { supabaseAuth } from './supabase'
import type { AuthClient } from './types'

export function buildAuth(): AuthClient {
  if (config.authMode === 'test') {
    // Only the automated browser tests sign in this way. Also refused by the
    // build (vite.config.ts); this is the second lock.
    if (!import.meta.env.DEV) {
      throw new Error('VITE_AUTH_MODE=test is for the browser tests and cannot be built.')
    }
    return testAuth()
  }
  if (!config.supabaseUrl || !config.supabaseKey) {
    throw new Error(
      'Sign-in is not set up: set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see the README).',
    )
  }
  return supabaseAuth(config.supabaseUrl, config.supabaseKey)
}
