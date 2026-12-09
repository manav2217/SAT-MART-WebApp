import { config } from '../config'
import { localAuth } from './local'
import { supabaseAuth } from './supabase'
import type { AuthClient } from './types'

export function buildAuth(): AuthClient {
  if (config.authMode === 'local') {
    // Also refused by the build (vite.config.ts); this is the second lock.
    if (!import.meta.env.DEV) {
      throw new Error('VITE_AUTH_MODE=local is for development and cannot be built for production.')
    }
    return localAuth()
  }
  if (!config.supabaseUrl || !config.supabaseKey) {
    throw new Error(
      'Sign-in is not set up: set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see the README).',
    )
  }
  return supabaseAuth(config.supabaseUrl, config.supabaseKey)
}
