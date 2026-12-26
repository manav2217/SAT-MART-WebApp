import { beforeEach, describe, expect, it, vi } from 'vitest'
import { localAuth } from './local'
import { AuthError } from './types'

beforeEach(() => {
  localStorage.clear()
})

describe('development sign-in', () => {
  it('starts signed out and tells a listener straight away', async () => {
    const auth = localAuth()
    const listener = vi.fn()
    auth.subscribe(listener)
    expect(listener).toHaveBeenCalledExactlyOnceWith(false)
    await expect(auth.getToken()).resolves.toBeNull()
  })

  it('keeps the token across a reload and forgets it on sign-out', async () => {
    const auth = localAuth()
    const listener = vi.fn()
    auth.subscribe(listener)

    await auth.signIn('', ' aaa.bbb.ccc ')
    expect(listener).toHaveBeenLastCalledWith(true)
    // A reload is a new client over the same storage.
    await expect(localAuth().getToken()).resolves.toBe('aaa.bbb.ccc')

    await auth.signOut()
    expect(listener).toHaveBeenLastCalledWith(false)
    await expect(localAuth().getToken()).resolves.toBeNull()
  })

  it('refuses what is not a token, and stays signed out', async () => {
    const auth = localAuth()
    await expect(auth.signIn('a@b.in', 'my-password')).rejects.toBeInstanceOf(AuthError)
    await expect(auth.getToken()).resolves.toBeNull()
  })

  it('stops telling a listener that has unsubscribed', async () => {
    const auth = localAuth()
    const listener = vi.fn()
    auth.subscribe(listener)()
    await auth.signIn('', 'a.b.c')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('sends no codes and has no passwords to change', async () => {
    const auth = localAuth()
    await expect(auth.sendCode('+919876543210')).rejects.toBeInstanceOf(AuthError)
    await expect(auth.verifyCode('+919876543210', '123456')).rejects.toBeInstanceOf(AuthError)
    await expect(auth.changePassword('x')).rejects.toBeInstanceOf(AuthError)
  })
})
