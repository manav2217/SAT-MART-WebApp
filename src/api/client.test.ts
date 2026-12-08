import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, message, NetworkError, setTokenSource, unwrap, uploadImage } from './client'

const reply = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' },
  })

function serverSays(status: number, body?: unknown) {
  const fetcher = vi.fn<typeof fetch>(() => Promise.resolve(reply(status, body)))
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

afterEach(() => {
  vi.unstubAllGlobals()
  setTokenSource(() => Promise.resolve(null))
})

describe('unwrap', () => {
  it('returns the data and sends the current token', async () => {
    const fetcher = serverSays(200, [{ store_id: 's1' }])
    setTokenSource(() => Promise.resolve('token-1'))

    const data = await unwrap(api.GET('/v1/me/memberships'))

    expect(data).toEqual([{ store_id: 's1' }])
    const request = fetcher.mock.calls[0]?.[0] as Request
    expect(request.url).toMatch(/\/v1\/me\/memberships$/)
    expect(request.headers.get('Authorization')).toBe('Bearer token-1')
  })

  it('sends no Authorization header when signed out', async () => {
    const fetcher = serverSays(200, [])
    await unwrap(api.GET('/v1/me/memberships'))
    expect((fetcher.mock.calls[0]?.[0] as Request).headers.has('Authorization')).toBe(false)
  })

  it("throws the API's own error with its code", async () => {
    serverSays(409, {
      title: 'This order cannot be changed that way',
      detail: 'It is already completed.',
      status: 409,
      code: 'order.invalid_transition',
      request_id: 'r-1',
    })

    const error = await unwrap(api.GET('/v1/me/memberships')).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 409,
      code: 'order.invalid_transition',
      requestId: 'r-1',
      message: 'This order cannot be changed that way. It is already completed.',
    })
  })

  it('copes with an error that is not from the API (a proxy, a crash page)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 }))),
    )
    const error = await unwrap(api.GET('/v1/me/memberships')).catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 502, code: 'http.502', title: 'Something went wrong' })
  })

  it('says so when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    )
    await expect(unwrap(api.GET('/v1/me/memberships'))).rejects.toBeInstanceOf(NetworkError)
  })
})

describe('message', () => {
  const error = (status: number) => new ApiError(status, 'x', 'Out of stock', 'Only 2 left.', null)

  it('shows what the API said for a mistake the person can fix', () => {
    expect(message(error(409))).toBe('Out of stock. Only 2 left.')
  })

  it('never shows the insides of a server failure', () => {
    expect(message(error(500))).toBe('Something went wrong on our side. Please try again.')
    expect(message(error(401))).toBe('Your session has ended. Please sign in again.')
  })

  it('has something to say for anything else', () => {
    expect(message(new NetworkError())).toMatch(/Can't reach the server/)
    expect(message('boom')).toBe('Something went wrong. Please try again.')
  })
})

describe('uploadImage', () => {
  const file = new File(['x'], 'salt.png', { type: 'image/png' })

  it('posts the file as it is, with its type and the token', async () => {
    const fetcher = serverSays(201, { path: 'p/salt.png', url: '/media/p/salt.png' })
    setTokenSource(() => Promise.resolve('token-1'))

    await expect(uploadImage('s1', file)).resolves.toEqual({
      path: 'p/salt.png',
      url: '/media/p/salt.png',
    })
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toMatch(/\/v1\/admin\/stores\/s1\/images$/)
    expect(init?.body).toBe(file)
    expect(init?.headers).toEqual({ 'Content-Type': 'image/png', Authorization: 'Bearer token-1' })
  })

  it('throws what the API said when the picture is refused', async () => {
    serverSays(413, { title: 'The picture is too large', code: 'image.too_large', status: 413 })
    await expect(uploadImage('s1', file)).rejects.toMatchObject({ code: 'image.too_large' })
  })
})
