import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import { LIVE, useStore } from '../app/store'
import { ago, qty, rupees, when } from '../lib/format'
import {
  ORDER_FILTERS,
  STATUS_LABEL,
  addressLines,
  canCancel,
  cashIsDue,
  howPaid,
  nextStep,
  type Order,
  type OrderStatus,
} from '../lib/orders'
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogActions,
  Empty,
  ErrorNote,
  PageHeader,
  Spinner,
  TextArea,
} from '../ui/kit'
import { useToast } from '../ui/toast'

const TONE: Record<OrderStatus, 'neutral' | 'good' | 'warn' | 'bad' | 'info'> = {
  pending_payment: 'neutral',
  placed: 'warn',
  confirmed: 'info',
  packed: 'info',
  out_for_delivery: 'info',
  ready_for_pickup: 'info',
  completed: 'good',
  cancelled: 'bad',
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={TONE[status]}>{STATUS_LABEL[status]}</Badge>
}

export function Orders({ filter, orderId }: { filter: string; orderId?: string }) {
  const { storeId } = useStore()
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const chosen = ORDER_FILTERS.find((f) => f.key === filter) ?? ORDER_FILTERS[0]
  if (!chosen) throw new Error('no order filters')

  const orders = useInfiniteQuery({
    queryKey: ['store', storeId, 'orders', 'list', chosen.key, search],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/v1/admin/stores/{store_id}/orders', {
          params: {
            path: { store_id: storeId },
            query: {
              // Searching looks through every order, whatever tab is open.
              status: search ? undefined : chosen.statuses,
              q: search || undefined,
              cursor: pageParam,
              limit: 30,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    refetchInterval: LIVE,
  })
  const rows = orders.data?.pages.flatMap((page) => page.items) ?? []
  const close = () =>
    void navigate({ to: '/s/$storeId/orders', params: { storeId }, search: { filter } })

  return (
    <>
      <PageHeader title="Orders">
        <form
          role="search"
          className="relative"
          onSubmit={(event: SyntheticEvent) => {
            event.preventDefault()
            setSearch(typed.trim())
          }}
        >
          <Search className="absolute left-3 top-2.5 size-5 text-faint" aria-hidden />
          <input
            type="search"
            aria-label="Search orders"
            placeholder="Order no., phone or name"
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value)
              if (event.target.value === '') setSearch('')
            }}
            className="h-10 w-64 rounded-full border border-line bg-white pl-10 pr-4 text-sm"
          />
        </form>
      </PageHeader>

      <div role="tablist" aria-label="Order status" className="mb-4 flex flex-wrap gap-2">
        {ORDER_FILTERS.map((f) => (
          <Link
            key={f.key}
            role="tab"
            aria-selected={!search && f.key === chosen.key}
            to="/s/$storeId/orders"
            params={{ storeId }}
            search={{ filter: f.key }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${
              !search && f.key === chosen.key
                ? 'border-evergreen bg-evergreen text-white'
                : 'border-line bg-white text-ink hover:bg-pearl'
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <Card>
        {orders.isPending ? (
          <Spinner />
        ) : orders.isError ? (
          <div className="p-4">
            <ErrorNote error={orders.error} onRetry={() => void orders.refetch()} />
          </div>
        ) : rows.length === 0 ? (
          <Empty title={search ? `Nothing matches "${search}"` : 'No orders here'} />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((order) => (
              <li key={order.id}>
                <Link
                  to="/s/$storeId/orders/$orderId"
                  params={{ storeId, orderId: order.id }}
                  search={{ filter }}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-pearl sm:grid-cols-[6rem_1fr_auto_6rem]"
                >
                  <span className="font-display text-lg font-bold text-evergreen">
                    #{order.order_no}
                  </span>
                  <span className="order-3 col-span-2 text-sm text-muted sm:order-none sm:col-span-1">
                    <span className="font-medium text-ink">
                      {order.customer_name ?? 'Customer'}
                    </span>{' '}
                    · {order.fulfillment === 'delivery' ? 'Home delivery' : 'Store pickup'} ·{' '}
                    {howPaid(order)} · {ago(order.created_at)}
                    <span className="font-semibold text-ink sm:hidden">
                      {' '}
                      · {rupees(order.total_paise)}
                    </span>
                  </span>
                  <StatusBadge status={order.status} />
                  <span className="hidden text-right font-semibold sm:block">
                    {rupees(order.total_paise)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {orders.hasNextPage && (
          <div className="border-t border-line p-3 text-center">
            <Button busy={orders.isFetchingNextPage} onClick={() => void orders.fetchNextPage()}>
              Show more
            </Button>
          </div>
        )}
      </Card>

      {orderId && (
        <Dialog title="Order" wide onClose={close}>
          <OrderDetail orderId={orderId} />
        </Dialog>
      )}
    </>
  )
}

function OrderDetail({ orderId }: { orderId: string }) {
  const store = useStore()
  const { storeId } = store
  const toast = useToast()
  const queryClient = useQueryClient()
  const [cancelling, setCancelling] = useState(false)
  const key = ['store', storeId, 'orders', 'one', orderId]
  const path = { store_id: storeId, order_id: orderId }

  const order = useQuery({
    queryKey: key,
    queryFn: () =>
      unwrap(api.GET('/v1/admin/stores/{store_id}/orders/{order_id}', { params: { path } })),
    refetchInterval: LIVE,
  })

  const saved = (updated: Order, text: string) => {
    queryClient.setQueryData(key, updated)
    void queryClient.invalidateQueries({ queryKey: ['store', storeId, 'orders', 'list'] })
    void queryClient.invalidateQueries({ queryKey: ['store', storeId, 'stats'] })
    toast.done(text)
  }
  const move = useMutation({
    mutationFn: (change: { status: OrderStatus; note?: string }) =>
      unwrap(
        api.POST('/v1/admin/stores/{store_id}/orders/{order_id}/status', {
          params: { path },
          body: change,
        }),
      ),
    onSuccess: (updated) => {
      setCancelling(false)
      saved(updated, `Order #${updated.order_no}: ${STATUS_LABEL[updated.status].toLowerCase()}`)
    },
    onError: toast.failed,
  })
  const cash = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/v1/admin/stores/{store_id}/orders/{order_id}/payment-received', {
          params: { path },
        }),
      ),
    onSuccess: (updated) => saved(updated, 'Payment recorded'),
    onError: toast.failed,
  })
  const refund = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/v1/admin/stores/{store_id}/orders/{order_id}/refunded', { params: { path } }),
      ),
    onSuccess: (updated) => saved(updated, 'Refund recorded'),
    onError: toast.failed,
  })

  if (order.isPending) return <Spinner />
  if (order.isError) return <ErrorNote error={order.error} onRetry={() => void order.refetch()} />
  const o = order.data
  const step = nextStep(o)
  const busy = move.isPending || cash.isPending || refund.isPending

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-display text-2xl font-bold text-evergreen">#{o.order_no}</span>
        <StatusBadge status={o.status} />
        <Badge tone={o.payment_status === 'refund_pending' ? 'bad' : 'neutral'}>{howPaid(o)}</Badge>
        <span className="text-sm text-muted">{when(o.created_at)}</span>
      </div>

      <div className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <p className="font-semibold">{o.customer_name ?? 'Customer'}</p>
          {o.customer_phone && (
            <a href={`tel:${o.customer_phone}`} className="text-teal hover:underline">
              {o.customer_phone}
            </a>
          )}
        </div>
        <div>
          <p className="font-semibold">
            {o.fulfillment === 'delivery' ? 'Deliver to' : 'Collected at the store'}
          </p>
          {addressLines(o.address).map((line) => (
            <p key={line} className="text-muted">
              {line}
            </p>
          ))}
        </div>
      </div>
      {o.notes && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Note: {o.notes}</p>
      )}

      <table className="w-full text-sm">
        <tbody className="divide-y divide-line border-y border-line">
          {o.items.map((line) => (
            <tr key={line.item_id}>
              <td className="py-2">
                {line.name}
                {line.unit && <span className="text-muted"> · {line.unit}</span>}
              </td>
              <td className="py-2 text-right text-muted">
                {qty(line.qty)} × {rupees(line.price_paise)}
              </td>
              <td className="w-24 py-2 text-right font-medium">{rupees(line.line_total_paise)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {o.delivery_fee_paise > 0 && (
            <tr>
              <td colSpan={2} className="pt-2 text-right text-muted">
                Delivery
              </td>
              <td className="pt-2 text-right">{rupees(o.delivery_fee_paise)}</td>
            </tr>
          )}
          <tr>
            <td colSpan={2} className="pt-1 text-right font-semibold">
              Total
            </td>
            <td className="pt-1 text-right text-base font-bold">{rupees(o.total_paise)}</td>
          </tr>
        </tfoot>
      </table>

      {o.status === 'pending_payment' && (
        <p className="rounded-lg bg-pearl px-3 py-2 text-sm text-muted">
          Waiting for the customer to pay. It becomes a new order by itself when the payment
          arrives.
        </p>
      )}
      {o.payment_status === 'refund_pending' && (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {rupees(o.total_paise)} was paid for this cancelled order. Give it back
          {o.payment_method === 'online' ? " from the payment provider's dashboard" : ' in cash'},
          then record it here.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {step && (
          <Button
            variant="primary"
            busy={move.isPending}
            disabled={busy}
            onClick={() => move.mutate({ status: step.status })}
          >
            {step.label}
          </Button>
        )}
        {cashIsDue(o) && (
          <Button busy={cash.isPending} disabled={busy} onClick={() => cash.mutate()}>
            Payment received
          </Button>
        )}
        {o.payment_status === 'refund_pending' && store.can('refunds') && (
          <Button busy={refund.isPending} disabled={busy} onClick={() => refund.mutate()}>
            Refund made
          </Button>
        )}
        {canCancel(o) && (
          <Button variant="danger" disabled={busy} onClick={() => setCancelling(true)}>
            Cancel order
          </Button>
        )}
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-teal">History</summary>
        <ol className="mt-2 space-y-1 text-muted">
          {o.history.map((event, index) => (
            <li key={index}>
              {when(event.created_at)} ·{' '}
              {event.from_status === event.to_status
                ? (event.note ?? 'Payment')
                : STATUS_LABEL[event.to_status]}{' '}
              <span className="text-faint">
                by {event.actor === 'system' ? 'the system' : event.actor}
              </span>
              {event.note && event.from_status !== event.to_status && ` · ${event.note}`}
            </li>
          ))}
        </ol>
      </details>

      {cancelling && (
        <CancelDialog
          orderNo={o.order_no}
          busy={move.isPending}
          onClose={() => setCancelling(false)}
          onConfirm={(note) => move.mutate({ status: 'cancelled', note: note || undefined })}
        />
      )}
    </div>
  )
}

function CancelDialog({
  orderNo,
  busy,
  onClose,
  onConfirm,
}: {
  orderNo: number
  busy: boolean
  onClose: () => void
  onConfirm: (note: string) => void
}) {
  const [note, setNote] = useState('')
  return (
    <Dialog title={`Cancel order #${orderNo}?`} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        The customer is told, and the items go back on sale. This cannot be undone.
      </p>
      <TextArea
        label="Reason (optional)"
        hint="Kept in the order's history."
        maxLength={300}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <DialogActions>
        <Button onClick={onClose}>Keep</Button>
        <Button variant="danger" busy={busy} onClick={() => onConfirm(note.trim())}>
          Cancel order
        </Button>
      </DialogActions>
    </Dialog>
  )
}
