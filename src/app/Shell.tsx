import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Outlet, useNavigate, useParams } from '@tanstack/react-router'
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
import { ROLE_LABEL, type Ability } from '../lib/roles'
import { NotificationsButton } from '../screens/NotificationsButton'
import { Button, Dialog, DialogActions, Empty, ErrorNote, Spinner, TextField } from '../ui/kit'
import { useToast } from '../ui/toast'
import { LIVE, StoreContext, storeFrom, useMe, useMemberships, useStore } from './store'

const SECTIONS = [
  { to: '/s/$storeId/overview', label: 'Overview', icon: LayoutDashboard, needs: 'stats' },
  { to: '/s/$storeId/orders', label: 'Orders', icon: ReceiptText, needs: 'orders' },
  { to: '/s/$storeId/items', label: 'Items', icon: Package, needs: 'catalogue' },
  { to: '/s/$storeId/categories', label: 'Categories', icon: Shapes, needs: 'catalogue' },
  { to: '/s/$storeId/banners', label: 'Banners', icon: Images, needs: 'catalogue' },
  { to: '/s/$storeId/staff', label: 'Staff', icon: Users, needs: 'members' },
  { to: '/s/$storeId/sync', label: 'Sync', icon: RefreshCw, needs: 'sync' },
  { to: '/s/$storeId/settings', label: 'Settings', icon: Settings, needs: 'settings' },
  { to: '/s/$storeId/deliveries', label: 'Deliveries', icon: Bike, needs: 'deliveries' },
] as const satisfies { to: string; label: string; icon: LucideIcon; needs: Ability }[]

/** Finds the store in the address among the person's stores, then draws the frame. */
export function StoreLayout() {
  const { storeId } = useParams({ from: '/s/$storeId' })
  const memberships = useMemberships()
  if (memberships.isPending) return <Spinner />
  if (memberships.isError) {
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorNote error={memberships.error} onRetry={() => void memberships.refetch()} />
      </div>
    )
  }
  const membership = memberships.data.find((row) => row.store_id === storeId)
  if (!membership) {
    return (
      <Empty title="Store not found">
        You do not work at this store. <Link to="/">Go to your store</Link>.
      </Empty>
    )
  }
  return (
    <StoreContext value={storeFrom(membership)}>
      <Frame />
    </StoreContext>
  )
}

function Frame() {
  const store = useStore()
  const [menuOpen, setMenuOpen] = useState(false)
  const sections = SECTIONS.filter((section) => store.can(section.needs))
  // People who run the shop get their own pages; the delivery page is for delivery staff.
  const shown = store.can('orders')
    ? sections.filter((s) => s.to !== '/s/$storeId/deliveries')
    : sections

  const stats = useQuery({
    queryKey: ['store', store.storeId, 'stats'],
    queryFn: () =>
      unwrap(
        api.GET('/v1/admin/stores/{store_id}/stats', {
          params: { path: { store_id: store.storeId } },
        }),
      ),
    enabled: store.can('stats'),
    refetchInterval: LIVE,
  })
  const newOrders = stats.data?.new_orders ?? 0

  const nav = (
    <nav aria-label="Sections" className="flex flex-col gap-1 p-3">
      {shown.map((section) => (
        <Link
          key={section.to}
          to={section.to}
          params={{ storeId: store.storeId }}
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium text-ink hover:bg-pearl"
          activeProps={{ className: 'bg-mint font-bold text-evergreen hover:bg-mint' }}
        >
          <section.icon className="size-5" aria-hidden />
          <span className="flex-1">{section.label}</span>
          {section.to === '/s/$storeId/orders' && newOrders > 0 && (
            <span
              aria-label={`${newOrders} new`}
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
        <Brand name={store.name} />
        {nav}
      </aside>
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="relative h-full w-64 bg-white shadow-xl">
            <Brand name={store.name} />
            {nav}
          </aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-white/95 px-4 py-2 backdrop-blur">
          {shown.length > 1 && (
            <button
              type="button"
              aria-label="Menu"
              className="rounded-full p-2 text-muted hover:bg-mint lg:hidden"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          )}
          <StoreSwitcher />
          <div className="flex-1" />
          {store.can('orders') && <NotificationsButton />}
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

/** For someone who works at more than one store. */
function StoreSwitcher() {
  const store = useStore()
  const memberships = useMemberships()
  const navigate = useNavigate()
  const stores = memberships.data ?? []
  if (stores.length < 2) {
    return <span className="font-semibold text-evergreen lg:hidden">{store.name}</span>
  }
  return (
    <select
      aria-label="Store"
      value={store.storeId}
      className="h-9 rounded-full border border-line bg-white px-3 text-sm font-semibold"
      onChange={(event) => {
        const next = stores.find((row) => row.store_id === event.target.value)
        if (!next) return
        void navigate({
          to: next.role === 'delivery' ? '/s/$storeId/deliveries' : '/s/$storeId/overview',
          params: { storeId: next.store_id },
        })
      }}
    >
      {stores.map((row) => (
        <option key={row.store_id} value={row.store_id}>
          {row.store_name}
        </option>
      ))}
    </select>
  )
}

function Account() {
  const { auth } = useAuth()
  const store = useStore()
  const me = useMe()
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<'name' | 'password' | null>(null)
  const who = me.data?.full_name ?? me.data?.email ?? me.data?.phone ?? ''

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Account"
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
            aria-label="Close account menu"
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-line bg-white p-1 text-sm shadow-xl">
            <p className="px-3 py-2 text-muted">
              <span className="block truncate font-semibold text-ink">{who || 'Signed in'}</span>
              {ROLE_LABEL[store.role]} · {store.name}
            </p>
            {(
              [
                ['Change your name', () => setDialog('name')],
                ...(auth.kind === 'supabase'
                  ? ([['Change password', () => setDialog('password')]] as const)
                  : []),
                ['Sign out', () => void auth.signOut()],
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
      toast.done('Name saved')
      onClose()
    },
    onError: toast.failed,
  })
  return (
    <Dialog title="Your name" onClose={onClose}>
      <form
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <TextField
          label="Name"
          hint="Shown to the other staff."
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            Save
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
      toast.done('Password changed')
      onClose()
    },
    onError: toast.failed,
  })
  return (
    <Dialog title="Change password" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          if (password === again) save.mutate()
        }}
      >
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <TextField
          label="Type it again"
          type="password"
          autoComplete="new-password"
          required
          error={mismatch ? 'The two do not match.' : null}
          value={again}
          onChange={(event) => setAgain(event.target.value)}
        />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending} disabled={mismatch}>
            Change password
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
