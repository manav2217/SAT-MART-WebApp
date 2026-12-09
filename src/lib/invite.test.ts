import { afterEach, describe, expect, it } from 'vitest'
import { forgetInviteCode, inviteLink, rememberInviteCode, savedInviteCode } from './invite'

afterEach(() => {
  forgetInviteCode()
  window.history.replaceState(null, '', '/')
})

describe('invite links', () => {
  it('keeps the code from the link and takes it out of the address bar', () => {
    window.history.replaceState(null, '', '/?invite=abc123&x=1#top')
    rememberInviteCode()
    expect(savedInviteCode()).toBe('abc123')
    expect(window.location.search).toBe('?x=1')
    expect(window.location.hash).toBe('#top')
  })

  it('leaves the page alone without a code', () => {
    window.history.replaceState(null, '', '/orders?invite=')
    rememberInviteCode()
    expect(savedInviteCode()).toBe('')
    expect(window.location.search).toBe('?invite=')
  })

  it('uses the API link when there is one, else this dashboard', () => {
    expect(inviteLink('c', 'https://dash.example.in/?invite=c')).toBe(
      'https://dash.example.in/?invite=c',
    )
    expect(inviteLink('a b', null)).toBe(`${window.location.origin}/?invite=a%20b`)
  })
})
