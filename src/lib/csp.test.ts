import { describe, expect, it } from 'vitest'
import { CSP_MARKER, contentSecurityPolicy, originOf, withCsp } from './csp'

describe('originOf', () => {
  it('keeps only scheme, host and port', () => {
    expect(originOf('https://api.example.in/v1/')).toBe('https://api.example.in')
    expect(originOf('http://localhost:8000')).toBe('http://localhost:8000')
  })

  it('ignores missing, relative and odd addresses', () => {
    expect(originOf(undefined)).toBeNull()
    expect(originOf('')).toBeNull()
    expect(originOf('/v1')).toBeNull()
    expect(originOf('javascript:alert(1)')).toBeNull()
  })
})

describe('contentSecurityPolicy', () => {
  const policy = contentSecurityPolicy({
    apiUrl: 'https://api.example.in',
    supabaseUrl: 'https://abc.supabase.co',
  })
  const directive = (name: string) =>
    policy
      .split('; ')
      .find((d) => d.startsWith(`${name} `))
      ?.slice(name.length + 1)

  it('allows scripts only from the dashboard itself', () => {
    expect(directive('script-src')).toBe("'self'")
    expect(policy).not.toContain('unsafe-eval')
  })

  it('lets the dashboard talk only to the API and Supabase', () => {
    expect(directive('connect-src')).toBe("'self' https://api.example.in https://abc.supabase.co")
  })

  it('allows images from both, and a separate media address when given', () => {
    expect(directive('img-src')).toBe(
      "'self' data: blob: https://api.example.in https://abc.supabase.co",
    )
    const withMedia = contentSecurityPolicy({ mediaUrl: 'https://img.example.in/images/' })
    expect(withMedia).toContain("img-src 'self' data: blob: https://img.example.in;")
  })

  it('cannot be framed', () => {
    expect(directive('frame-ancestors')).toBe("'none'")
  })
})

describe('withCsp', () => {
  it('fills in the marker line', () => {
    const headers = `/*\n  X-Frame-Options: DENY\n  ${CSP_MARKER}\n`
    expect(withCsp(headers, "default-src 'self'")).toBe(
      "/*\n  X-Frame-Options: DENY\n  Content-Security-Policy: default-src 'self'\n",
    )
  })

  it('refuses a headers file without the marker', () => {
    expect(() => withCsp('/*\n', "default-src 'self'")).toThrow(/no "Content-Security-Policy/)
  })
})
