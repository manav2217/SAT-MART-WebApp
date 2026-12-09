/**
 * The Content-Security-Policy header for the deployed dashboard.
 *
 * Built at `vite build` time from the same addresses the bundle uses, and
 * written into dist/_headers (see vite.config.ts). The browser may then load
 * scripts only from the dashboard itself and talk only to the API and
 * Supabase, so an injected script could not send a session anywhere else.
 */

export interface CspAddresses {
  /** VITE_API_URL: the API, which also serves images in development. */
  apiUrl?: string
  /** VITE_SUPABASE_URL: sign-in, and the image bucket. */
  supabaseUrl?: string
  /** MEDIA_URL: where images are served from, if it is another address. */
  mediaUrl?: string
}

/** The origin (scheme, host, port) of an absolute address, or null. */
export function originOf(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.origin
  } catch {
    return null
  }
}

export function contentSecurityPolicy(addresses: CspAddresses): string {
  const api = originOf(addresses.apiUrl)
  const supabase = originOf(addresses.supabaseUrl)
  const media = originOf(addresses.mediaUrl)
  const list = (...sources: (string | null)[]) =>
    [...new Set(sources.filter((s): s is string => s !== null))].join(' ')

  return [
    "default-src 'self'",
    "script-src 'self'",
    // Tailwind's output is a file; React sets style attributes, which some
    // components rely on.
    "style-src 'self' 'unsafe-inline'",
    // blob: for the preview of an image before it is uploaded.
    `img-src ${list("'self'", 'data:', 'blob:', api, supabase, media)}`,
    `connect-src ${list("'self'", api, supabase)}`,
    "font-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ')
}

/** Puts the policy in place of the marker line in public/_headers. */
export const CSP_MARKER = 'Content-Security-Policy: (set at build time)'

export function withCsp(headers: string, policy: string): string {
  if (!headers.includes(CSP_MARKER)) {
    throw new Error(`public/_headers has no "${CSP_MARKER}" line to fill in.`)
  }
  return headers.replace(CSP_MARKER, `Content-Security-Policy: ${policy}`)
}
