import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/context'
import { AuthError, type AuthClient } from '../auth/types'
import { Login } from './Login'
import { NewPassword } from './NewPassword'

const calls = {
  signIn: vi.fn<(phone: string, password: string) => Promise<void>>(),
  sendCode: vi.fn<(phone: string) => Promise<void>>(),
  verifyCode: vi.fn<(phone: string, code: string, forReset?: boolean) => Promise<void>>(),
  changePassword: vi.fn<(password: string) => Promise<void>>(),
  signOut: vi.fn<() => Promise<void>>(),
}

function fakeAuth(kind: AuthClient['kind'] = 'supabase'): AuthClient {
  return {
    kind,
    getToken: () => Promise.resolve(null),
    subscribe: (listener) => {
      listener(false)
      return () => undefined
    },
    signIn: (phone, password) => calls.signIn(phone, password),
    sendCode: (phone) => calls.sendCode(phone),
    verifyCode: (phone, code, forReset) => calls.verifyCode(phone, code, forReset),
    changePassword: (password) => calls.changePassword(password),
    isRecovering: () => false,
    signOut: () => calls.signOut(),
  }
}

function show(page: React.ReactNode, kind: AuthClient['kind'] = 'supabase') {
  render(<AuthProvider auth={fakeAuth(kind)}>{page}</AuthProvider>)
  return userEvent.setup()
}

beforeEach(() => {
  for (const call of Object.values(calls)) call.mockReset().mockResolvedValue(undefined)
})

describe('signing in', () => {
  it('with an SMS code, the way everyone can', async () => {
    const user = show(<Login />)

    await user.type(screen.getByLabelText('Mobile number'), '098765 43210')
    await user.click(screen.getByRole('button', { name: 'Send code' }))

    expect(calls.sendCode).toHaveBeenCalledExactlyOnceWith('+919876543210')
    expect(screen.getByText(/We sent a 6-digit code to \+91 98765 43210/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Send the code again in \d+s/ })).toBeDisabled()

    await user.type(screen.getByLabelText('Code'), '12a3456')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(calls.verifyCode).toHaveBeenCalledExactlyOnceWith('+919876543210', '123456', false)
    expect(calls.signIn).not.toHaveBeenCalled()
  })

  it('refuses a number that is not an Indian mobile number', async () => {
    const user = show(<Login />)

    await user.type(screen.getByLabelText('Mobile number'), '079 2345678')
    await user.click(screen.getByRole('button', { name: 'Send code' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Type a 10-digit mobile number.')
    expect(calls.sendCode).not.toHaveBeenCalled()
  })

  it('with a password, for owners and managers', async () => {
    const user = show(<Login />)

    await user.click(
      screen.getByRole('button', { name: 'Owner or manager? Sign in with password' }),
    )
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.type(screen.getByLabelText('Password'), 'secret pass')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(calls.signIn).toHaveBeenCalledExactlyOnceWith('+919876543210', 'secret pass')
    expect(calls.sendCode).not.toHaveBeenCalled()
  })

  it('shows why it did not work', async () => {
    calls.signIn.mockRejectedValue(new AuthError('Wrong mobile number or password.'))
    const user = show(<Login />)

    await user.click(
      screen.getByRole('button', { name: 'Owner or manager? Sign in with password' }),
    )
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Wrong mobile number or password.')
  })

  it('after a forgotten password, signs in with a code to set a new one', async () => {
    const user = show(<Login />)

    await user.click(
      screen.getByRole('button', { name: 'Owner or manager? Sign in with password' }),
    )
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Send code' }))
    await user.type(screen.getByLabelText('Code'), '654321')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(calls.verifyCode).toHaveBeenCalledExactlyOnceWith('+919876543210', '654321', true)
  })

  it('lets the number be changed after a code was sent', async () => {
    const user = show(<Login />)
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Send code' }))

    await user.click(screen.getByRole('button', { name: 'Change number' }))

    expect(screen.getByLabelText('Mobile number')).toBeInTheDocument()
    expect(screen.queryByLabelText('Code')).not.toBeInTheDocument()
  })

  it('takes a token only in the automated browser tests', () => {
    show(<Login />, 'test')
    expect(screen.getByLabelText('Test token')).toBeInTheDocument()
    expect(screen.queryByLabelText('Mobile number')).not.toBeInTheDocument()
  })
})

describe('setting a new password', () => {
  it('saves it when both match', async () => {
    const user = show(<NewPassword />)

    await user.type(screen.getByLabelText('New password'), 'fresh pass 1')
    await user.type(screen.getByLabelText('Type it again'), 'fresh pass 1')
    await user.click(screen.getByRole('button', { name: 'Save password' }))

    expect(calls.changePassword).toHaveBeenCalledExactlyOnceWith('fresh pass 1')
  })

  it('does not save two different passwords', async () => {
    const user = show(<NewPassword />)

    await user.type(screen.getByLabelText('New password'), 'fresh pass 1')
    await user.type(screen.getByLabelText('Type it again'), 'fresh pass 2')

    expect(screen.getByText('The two do not match.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save password' })).toBeDisabled()
  })

  it('shows a refusal and lets them try again', async () => {
    calls.changePassword.mockRejectedValue(new AuthError('Password is too weak'))
    const user = show(<NewPassword />)

    await user.type(screen.getByLabelText('New password'), '12345678')
    await user.type(screen.getByLabelText('Type it again'), '12345678')
    await user.click(screen.getByRole('button', { name: 'Save password' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Password is too weak')
    expect(screen.getByRole('button', { name: 'Save password' })).toBeEnabled()
  })

  it('can be left by signing out', async () => {
    const user = show(<NewPassword />)
    await user.click(screen.getByRole('button', { name: 'Cancel and sign out' }))
    expect(calls.signOut).toHaveBeenCalledOnce()
  })
})
