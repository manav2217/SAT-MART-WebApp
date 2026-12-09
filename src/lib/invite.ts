/**
 * The invitation code from an invite link (`/?invite=CODE`).
 *
 * Kept for the browser tab, so it survives signing in or creating a login
 * first, and taken out of the address bar so it is not left in the history.
 */
const KEY = 'satmart.invite'

export function rememberInviteCode(location: Location = window.location): void {
  const params = new URLSearchParams(location.search)
  const code = params.get('invite')?.trim()
  if (!code) return
  sessionStorage.setItem(KEY, code)
  params.delete('invite')
  const rest = params.toString()
  window.history.replaceState(
    null,
    '',
    location.pathname + (rest ? `?${rest}` : '') + location.hash,
  )
}

export function savedInviteCode(): string {
  return sessionStorage.getItem(KEY) ?? ''
}

export function forgetInviteCode(): void {
  sessionStorage.removeItem(KEY)
}

/** The link to send to someone who was invited. */
export function inviteLink(code: string, acceptUrl: string | null | undefined): string {
  return acceptUrl ?? `${window.location.origin}/?invite=${encodeURIComponent(code)}`
}
