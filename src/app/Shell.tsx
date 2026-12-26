import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, Outlet } from '@tanstack/react-router'
import {
  Bike,
  CircleUserRound,
  Images,
  LayoutDashboard,
  Menu,
  Package,
  ReceiptText,
  RefreshCw,
  Settings,
  Shapes,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import { useAuth } from '../auth/context'
import { msg, t } from '../i18n'
import { ROLE_LABEL, type Ability } from '../lib/roles'
import { NotificationsButton } from '../screens/NotificationsButton'
import { Button, Dialog, DialogActions, ErrorNote, Spinner, TextField } from '../ui/kit'
import { showPhone } from '../lib/phone'
import { LanguageSwitch } from '../ui/LanguageSwitch'
import { useToast } from '../ui/toast'
import { LIVE, StaffContext, staffFrom, useMe, useStaff, useStaffRole } from './shop'

const SECTIONS = [
  { to: '/overview', label: msg('Overview'), icon: LayoutDashboard, needs: 'stats' },
  { to: '/orders', label: msg('Orders'), icon: ReceiptText, needs: 'orders' },
  { to: '/items', label: msg('Items'), icon: Package, needs: 'catalogue' },
  { to: '/categories', label: msg('Categories'), icon: Shapes, needs: 'catalogue' },
  { to: '/banners', label: msg('Banners'), icon: Images, needs: 'catalogue' },
  { to: '/staff', label: msg('Staff'), icon: Users, needs: 'members' },
  { to: '/sync', label: msg('Sync'), icon: RefreshCw, needs: 'sync' },
  { to: '/settings', label: msg('Settings'), icon: Settings, needs: 'settings' },
  { to: '/deliveries', label: msg('Deliveries'), icon: Bike, needs: 'deliveries' },
] as const satisfies { to: string; label: string; icon: LucideIcon; needs: Ability }[]

/** Checks the person is staff, then draws the frame. Anyone else goes to "/" to join. */
export function StaffLayout() {
  const role = useStaffRole()
  if (role.isPending) return <Spinner />
  if (role.isError) {
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorNote error={role.error} onRetry={() => void role.refetch()} />
      </div>
    )
  }
  if (!role.data) return <Navigate to="/" replace />
  return (
    <StaffContext value={staffFrom(role.data)}>
      <Frame />
    </StaffContext>
  )
}

function Frame() {
  const staff = useStaff()
  const [menuOpen, setMenuOpen] = useState(false)
  const sections = SECTIONS.filter((section) => staff.can(section.needs))
  // People who run the shop get their own pages; the delivery page is for delivery staff.
  const shown = staff.can('orders') ? sections.filter((s) => s.to !== '/deliveries') : sections

  const stats = useQuery({
    queryKey: ['shop', 'stats'],
    queryFn: () => unwrap(api.GET('/v1/admin/stats')),
    enabled: staff.can('stats'),
    refetchInterval: LIVE,
  })
  const newOrders = stats.data?.new_orders ?? 0

  const nav = (
    <nav aria-label={t('Sections')} className="flex flex-col gap-1 p-3">
      {shown.map((section) => (
        <Link
          key={section.to}
          to={section.to}
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium text-ink hover:bg-pearl"
          activeProps={{ className: 'bg-mint font-bold text-evergreen hover:bg-mint' }}
        >
          <section.icon className="size-5" aria-hidden />
          <span className="flex-1">{t(section.label)}</span>
          {section.to === '/orders' && newOrders > 0 && (
            <span
              aria-label={t('{n} new', { n: newOrders })}
              className="rounded-full bg-turmeric px-2 text-xs font-bold text-ink"
            >
              {newOrders}
            </span>
          )}
        </Link>
      ))}
    </nav>
  )

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="hidden border-r border-line bg-white lg:block">
        <Brand name={staff.shopName} />
        {nav}
      </aside>
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label={t('Close menu')}
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="relative h-full w-64 bg-white shadow-xl">
            <Brand name={staff.shopName} />
            {nav}
          </aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-white/95 px-4 py-2 backdrop-blur">
          {shown.length > 1 && (
            <button
              type="button"
              aria-label={t('Menu')}
              className="rounded-full p-2 text-muted hover:bg-mint lg:hidden"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          )}
          <span className="font-semibold text-evergreen lg:hidden">{staff.shopName}</span>
          <div className="flex-1" />
          <LanguageSwitch />
          {staff.can('orders') && <NotificationsButton />}
          <Account />
        </header>
        <main className="mx-auto max-w-6xl p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function Brand({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-line px-5 py-4">
      <img src="/brand/logo_mark.png" alt="" className="size-9" />
      <span className="font-display text-lg font-bold text-evergreen">{name}</span>
    </div>
  )
}

function Account() {
  const { auth } = useAuth()
  const staff = useStaff()
  const me = useMe()
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<'name' | 'password' | null>(null)
  const who =
    me.data?.full_name ?? (me.data?.phone ? showPhone(me.data.phone) : null) ?? me.data?.email ?? ''

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={t('Account')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex size-10 items-center justify-center rounded-full bg-mint font-bold text-evergreen"
      >
        {who ? who.charAt(0).toUpperCase() : <CircleUserRound className="size-5" aria-hidden />}
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label={t('Close account menu')}
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-line bg-white p-1 text-sm shadow-xl">
            <p className="px-3 py-2 text-muted">
              <span className="block truncate font-semibold text-ink">{who || t('Signed in')}</span>
              {t(ROLE_LABEL[staff.role])} · {staff.shopName}
            </p>
            {(
              [
                [t('Change your name'), () => setDialog('name')],
                // Owners and managers may sign in with a password; staff use SMS codes.
                ...(auth.kind === 'supabase' && (staff.role === 'owner' || staff.role === 'manager')
                  ? ([[t('Set password'), () => setDialog('password')]] as const)
                  : []),
                [t('Sign out'), () => void auth.signOut()],
              ] as const
            ).map(([label, run]) => (
              <button
                key={label}
                type="button"
                className="block w-full rounded-lg px-3 py-2 text-left hover:bg-pearl"
                onClick={() => {
                  setOpen(false)
                  run()
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {dialog === 'name' && (
        <NameDialog current={me.data?.full_name ?? ''} onClose={() => setDialog(null)} />
      )}
      {dialog === 'password' && <PasswordDialog onClose={() => setDialog(null)} />}
    </div>
  )
}

function NameDialog({ current, onClose }: { current: string; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [name, setName] = useState(current)
  const save = useMutation({
    mutationFn: () => unwrap(api.PATCH('/v1/me', { body: { full_name: name.trim() || null } })),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['me'] })
      toast.done(t('Name saved'))
      onClose()
    },
    onError: toast.failed,
  })
  return (
    <Dialog title={t('Your name')} onClose={onClose}>
      <form
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <TextField
          label={t('Name')}
          hint={t('Shown to the other staff.')}
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <DialogActions>
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            {t('Save')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const { auth } = useAuth()
  const toast = useToast()
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const mismatch = again !== '' && again !== password
  const save = useMutation({
    mutationFn: () => auth.changePassword(password),
    onSuccess: () => {
      toast.done(t('Password saved'))
      onClose()
    },
    onError: toast.failed,
  })
  return (
    <Dialog title={t('Set password')} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          if (password === again) save.mutate()
        }}
      >
        <TextField
          label={t('New password')}
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <TextField
          label={t('Type it again')}
          type="password"
          autoComplete="new-password"
          required
          error={mismatch ? t('The two do not match.') : null}
          value={again}
          onChange={(event) => setAgain(event.target.value)}
        />
        <DialogActions>
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" busy={save.isPending} disabled={mismatch}>
            {t('Save password')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
