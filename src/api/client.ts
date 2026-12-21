/**
 * The one way the dashboard talks to the API.
 *
 * Paths, parameters and response shapes come from `schema.d.ts`, which is
 * generated from the API's own description (`npm run api:types`), so a call
 * the API does not offer fails to compile.
 */
import createClient, { type Middleware } from 'openapi-fetch'
import { config } from '../config'
import { msg, t } from '../i18n'
import type { paths } from './schema'

/** An error the API reported on purpose (RFC 9457 problem details). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** Stable and machine-readable, e.g. "order.invalid_transition". */
    readonly code: string,
    readonly title: string,
    readonly detail: string | null,
    readonly requestId: string | null,
  ) {
    super(detail ? `${title}. ${detail}` : title)
    this.name = 'ApiError'
  }
}

/** The server could not be reached at all. */
export class NetworkError extends Error {
  constructor() {
    super(msg("Can't reach the server. Check your connection and try again."))
    this.name = 'NetworkError'
  }
}

let tokenSource: () => Promise<string | null> = () => Promise.resolve(null)

/** Called once at start-up with the sign-in module's "current token". */
export function setTokenSource(source: () => Promise<string | null>): void {
  tokenSource = source
}

const auth: Middleware = {
  async onRequest({ request }) {
    const token = await tokenSource()
    if (token) request.headers.set('Authorization', `Bearer ${token}`)
    return request
  },
}

export const api = createClient<paths>({
  baseUrl: config.apiUrl,
  // Looked up per call rather than captured once, so tests can stand in for the network.
  fetch: (request) => globalThis.fetch(request),
})
api.use(auth)

function text(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

function toError(response: Response, body: unknown): ApiError {
  const problem = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  return new ApiError(
    response.status,
    text(problem.code) ?? `http.${response.status}`,
    text(problem.title) ?? msg('Something went wrong'),
    text(problem.detail),
    text(problem.request_id),
  )
}

type Result<T> = { data?: T; error?: unknown; response: Response }

/** Turns openapi-fetch's `{data, error}` into a value or a thrown error. */
export async function unwrap<T>(call: Promise<Result<T>>): Promise<T> {
  let result: Result<T>
  try {
    result = await call
  } catch {
    throw new NetworkError()
  }
  if (!result.response.ok) throw toError(result.response, result.error)
  return result.data as T
}

/** What to show a person for any error. */
export function message(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return t('Your session has ended. Please sign in again.')
    if (error.status >= 500) return t('Something went wrong on our side. Please try again.')
    // The API writes in English; the common messages have a Gujarati version.
    return error.detail ? `${t(error.title)}. ${t(error.detail)}` : t(error.title)
  }
  if (error instanceof Error) return t(error.message)
  return t('Something went wrong. Please try again.')
}

/** Uploads a picture and returns the `path` to save on an item, category or banner. */
export async function uploadImage(file: File): Promise<{ path: string; url: string }> {
  const token = await tokenSource()
  let response: Response
  try {
    response = await fetch(`${config.apiUrl}/v1/admin/images`, {
      method: 'POST',
      headers: {
        'Content-Type': file.type,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: file,
    })
  } catch {
    throw new NetworkError()
  }
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) throw toError(response, body)
  return body as { path: string; url: string }
}
