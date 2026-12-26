import { useQueryClient } from '@tanstack/react-query'
import {
  Navigate,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  useRouterState,
} from '@tanstack/react-router'
import { useEffect } from 'react'
import { useAuth } from '../auth/context'
import { Banners } from '../screens/Banners'
import { Categories } from '../screens/Categories'
import { Deliveries } from '../screens/Deliveries'
import { Home } from '../screens/Home'
import { Items } from '../screens/Items'
import { Login } from '../screens/Login'
import { NewPassword } from '../screens/NewPassword'
import { Orders } from '../screens/Orders'
import { Overview } from '../screens/Overview'
import { Settings } from '../screens/Settings'
import { Staff } from '../screens/Staff'
import { Sync } from '../screens/Sync'
import { Empty, Spinner } from '../ui/kit'
import { StaffLayout } from './Shell'
import { t } from '../i18n'

/** Everything except the sign-in page needs a signed-in person, and the other way round. */
function Root() {
  const { signedIn, recovering } = useAuth()
  const queryClient = useQueryClient()
  // What is on screen right now, not where a redirect in progress is heading:
  // otherwise a page could show for a moment to someone it is not for.
  const onLogin = useRouterState({
    select: (state) => state.matches.some((match) => match.routeId === '/login'),
  })
  // Nothing read for one person is ever shown to the next.
  useEffect(() => {
    if (signedIn === false) queryClient.clear()
  }, [signedIn, queryClient])

  if (signedIn === null) return <Spinner />
  // Signed in with a code because the password was forgotten: a new one first.
  if (signedIn && recovering) return <NewPassword />
  if (!signedIn && !onLogin) return <Navigate to="/login" replace />
  if (signedIn && onLogin) return <Navigate to="/" replace />
  return <Outlet />
}

const root = createRootRoute({
  component: Root,
  notFoundComponent: () => <Empty title={t('Page not found')} />,
})
const login = createRoute({ getParentRoute: () => root, path: '/login', component: Login })
const home = createRoute({ getParentRoute: () => root, path: '/', component: Home })
/** Every dashboard page: needs a staff role, and draws the frame around the page. */
const staff = createRoute({
  getParentRoute: () => root,
  id: 'staff',
  component: StaffLayout,
})

type OrdersSearch = { filter?: string }
const ordersSearch = (search: Record<string, unknown>): OrdersSearch => ({
  filter: typeof search.filter === 'string' ? search.filter : undefined,
})

const orders = createRoute({
  getParentRoute: () => staff,
  path: 'orders',
  validateSearch: ordersSearch,
  component: function OrdersPage() {
    return <Orders filter={orders.useSearch().filter ?? 'new'} />
  },
})
const order = createRoute({
  getParentRoute: () => staff,
  path: 'orders/$orderId',
  validateSearch: ordersSearch,
  component: function OrderPage() {
    return <Orders filter={order.useSearch().filter ?? 'new'} orderId={order.useParams().orderId} />
  },
})

const page = <Path extends string>(path: Path, component: () => React.JSX.Element) =>
  createRoute({ getParentRoute: () => staff, path, component })

const routeTree = root.addChildren([
  login,
  home,
  staff.addChildren([
    page('overview', Overview),
    orders,
    order,
    page('items', Items),
    page('categories', Categories),
    page('banners', Banners),
    page('staff', Staff),
    page('sync', Sync),
    page('settings', Settings),
    page('deliveries', Deliveries),
  ]),
])

export const router = createRouter({ routeTree, defaultPreload: false })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
