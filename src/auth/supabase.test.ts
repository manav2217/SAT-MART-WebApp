import { beforeEach, describe, expect, it, vi } from 'vitest'

type Listener = (event: string, session: object | null) => void
type Result = { error: { message: string } | null }

const fake = vi.hoisted(() => ({
  listeners: [] as Listener[],
  signInWithPassword: vi.fn<(body: object) => Promise<Result>>(),
  signInWithOtp: vi.fn<(body: object) => Promise<Result>>(),
  verifyOtp: vi.fn<(body: object) => Promise<Result>>(),
  updateUser: vi.fn<(body: object) => Promise<Result>>(),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (listener: Listener) => {
        fake.listeners.push(listener)
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      },
      signInWithPassword: fake.signInWithPassword,
      signInWithOtp: fake.signInWithOtp,
      verifyOtp: async (body: object) => {
        const result = await fake.verifyOtp(body)
        // Supabase signs the person in before it answers.
        if (!result.error) emit('SIGNED_IN', SESSION)
        return result
      },
      updateUser: fake.updateUser,
    },
  }),
}))

const { supabaseAuth } = await import('./supabase')

const SESSION = { access_token: 'token' }
const PHONE = '+919876543210'
const OK: Result = { error: null }
const refused = (message: string): Result => ({ error: { message } })
function emit(event: string, session: object | null) {
  fake.listeners.forEach((listener) => listener(event, session))
}
const make = () => supabaseAuth('https://abc.supabase.co', 'key')

beforeEach(() => {
  fake.listeners = []
  for (const call of [
    fake.signInWithPassword,
    fake.signInWithOtp,
    fake.verifyOtp,
    fake.updateUser,
  ]) {
    call.mockReset().mockResolvedValue(OK)
  }
})

describe('signing in by mobile number', () => {
  it('with a password', async () => {
    await make().signIn(PHONE, 'secret pass')
    expect(fake.signInWithPassword).toHaveBeenCalledExactlyOnceWith({
      phone: PHONE,
      password: 'secret pass',
    })
  })

  it('with a texted code', async () => {
    const auth = make()
    await auth.sendCode(PHONE)
    await auth.verifyCode(PHONE, ' 123456 ')

    expect(fake.signInWithOtp).toHaveBeenCalledExactlyOnceWith({ phone: PHONE })
    expect(fake.verifyOtp).toHaveBeenCalledExactlyOnceWith({
      phone: PHONE,
      token: '123456',
      type: 'sms',
    })
    expect(auth.isRecovering()).toBe(false)
  })

  it.each([
    ['Invalid login credentials', 'Wrong mobile number or password.'],
    ['Token has expired or is invalid', 'That code is wrong or has expired. Ask for a new one.'],
    [
      'For security purposes, you can only request this after 42 seconds.',
      'Too many codes asked for. Wait a minute, then try again.',
    ],
    [
      'Error sending SMS OTP to provider',
      'The code could not be sent to this number. Try again later.',
    ],
    ['Something new', 'Something new'],
  ])('explains %j', async (supabase, shown) => {
    fake.signInWithPassword.mockResolvedValue(refused(supabase))
    await expect(make().signIn(PHONE, 'x')).rejects.toThrow(shown)
  })
})

describe('a forgotten password', () => {
  it('asks for a new one after signing in with the code, until it is saved', async () => {
    const auth = make()
    const listener = vi.fn()
    auth.subscribe(listener)
    emit('INITIAL_SESSION', null)

    await auth.verifyCode(PHONE, '123456', true)

    expect(listener).toHaveBeenLastCalledWith(true)
    expect(auth.isRecovering()).toBe(true)

    await auth.changePassword('a new password')

    expect(fake.updateUser).toHaveBeenCalledWith({ password: 'a new password' })
    expect(auth.isRecovering()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(3)
  })

  it('a wrong code changes nothing', async () => {
    const auth = make()
    fake.verifyOtp.mockResolvedValue(refused('Token has expired or is invalid'))

    await expect(auth.verifyCode(PHONE, '000000', true)).rejects.toThrow('That code is wrong')
    expect(auth.isRecovering()).toBe(false)
  })

  it('stays asked if saving fails', async () => {
    const auth = make()
    await auth.verifyCode(PHONE, '123456', true)
    fake.updateUser.mockResolvedValue(refused('Password should be at least 8 characters'))

    await expect(auth.changePassword('short')).rejects.toThrow('at least 8')
    expect(auth.isRecovering()).toBe(true)
  })

  it('ends on sign-out', async () => {
    const auth = make()
    await auth.verifyCode(PHONE, '123456', true)
    emit('SIGNED_OUT', null)
    expect(auth.isRecovering()).toBe(false)
  })
})

describe('signed in or out', () => {
  it('tells a listener only once Supabase knows, and every change after', () => {
    const auth = make()
    const listener = vi.fn()
    auth.subscribe(listener)
    expect(listener).not.toHaveBeenCalled()

    emit('INITIAL_SESSION', null)
    expect(listener).toHaveBeenLastCalledWith(false)

    const late = vi.fn()
    auth.subscribe(late)
    expect(late).toHaveBeenCalledExactlyOnceWith(false)

    emit('SIGNED_IN', SESSION)
    expect(listener).toHaveBeenLastCalledWith(true)
  })

  it('stops telling a listener that left', () => {
    const auth = make()
    const listener = vi.fn()
    const stop = auth.subscribe(listener)
    stop()
    emit('SIGNED_IN', SESSION)
    expect(listener).not.toHaveBeenCalled()
  })
})
