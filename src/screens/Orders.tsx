import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import { LIVE, useStaff } from '../app/shop'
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
import { msg, t } from '../i18n'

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

const ACTOR: Record<Order['history'][number]['actor'], string> = {
  customer: msg('the customer'),
  staff: msg('staff'),
  system: msg('the system'),
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={TONE[status]}>{t(STATUS_LABEL[status])}</Badge>
}

export function Orders({ filter, orderId }: { filter: string; orderId?: string }) {
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const chosen = ORDER_FILTERS.find((f) => f.key === filter) ?? ORDER_FILTERS[0]
  if (!chosen) throw new Error('no order filters')

  const orders = useInfiniteQuery({
    queryKey: ['shop', 'orders', 'list', chosen.key, search],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/v1/admin/orders', {
          params: {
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
  const close = () => void navigate({ to: '/orders', search: { filter } })

  return (
    <>
      <PageHeader title={t('Orders')}>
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
            aria-label={t('Search orders')}
            placeholder={t('Order no., phone or name')}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value)
              if (event.target.value === '') setSearch('')
            }}
            className="h-10 w-64 rounded-full border border-line bg-white pl-10 pr-4 text-sm"
          />
        </form>
      </PageHeader>

      <div role="tablist" aria-label={t('Order status')} className="mb-4 flex flex-wrap gap-2">
        {ORDER_FILTERS.map((f) => (
          <Link
            key={f.key}
            role="tab"
            aria-selected={!search && f.key === chosen.key}
            to="/orders"
            search={{ filter: f.key }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${
              !search && f.key === chosen.key
                ? 'border-evergreen bg-evergreen text-white'
                : 'border-line bg-white text-ink hover:bg-pearl'
            }`}
          >
            {t(f.label)}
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
          <Empty
            title={search ? t('Nothing matches "{search}"', { search }) : t('No orders here')}
          />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((order) => (
              <li key={order.id}>
                <Link
                  to="/orders/$orderId"
                  params={{ orderId: order.id }}
                  search={{ filter }}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-pearl sm:grid-cols-[6rem_1fr_auto_6rem]"
                >
                  <span className="font-display text-lg font-bold text-evergreen">
                    #{order.order_no}
                  </span>
                  <span className="order-3 col-span-2 text-sm text-muted sm:order-none sm:col-span-1">
                    <span className="font-medium text-ink">
                      {order.customer_name ?? t('Customer')}
                    </span>{' '}
                    · {order.fulfillment === 'delivery' ? t('Home delivery') : t('Shop pickup')} ·{' '}
                    {howPaid(order)} · {ago(order.created_at)}
                    {order.scheduled_for && (
                      <span className="font-medium text-amber-700">
                        {' '}
                        · {t('After hours, start {when}', { when: when(order.scheduled_for) })}
                      </span>
                    )}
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
              {t('Show more')}
            </Button>
          </div>
        )}
      </Card>

      {orderId && (
        <Dialog title={t('Order')} wide onClose={close}>
          <OrderDetail orderId={orderId} />
        </Dialog>
      )}
    </>
  )
}

function OrderDetail({ orderId }: { orderId: string }) {
  const staff = useStaff()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [cancelling, setCancelling] = useState(false)
  const key = ['shop', 'orders', 'one', orderId]
  const path = { order_id: orderId }

  const order = useQuery({
    queryKey: key,
    queryFn: () => unwrap(api.GET('/v1/admin/orders/{order_id}', { params: { path } })),
    refetchInterval: LIVE,
  })

  const saved = (updated: Order, text: string) => {
    queryClient.setQueryData(key, updated)
    void queryClient.invalidateQueries({ queryKey: ['shop', 'orders', 'list'] })
    void queryClient.invalidateQueries({ queryKey: ['shop', 'stats'] })
    toast.done(text)
  }
  const move = useMutation({
    mutationFn: (change: { status: OrderStatus; note?: string }) =>
      unwrap(
        api.POST('/v1/admin/orders/{order_id}/status', {
          params: { path },
          body: change,
        }),
      ),
    onSuccess: (updated) => {
      setCancelling(false)
      saved(
        updated,
        t('Order #{no}: {status}', {
          no: updated.order_no,
          status: t(STATUS_LABEL[updated.status]),
        }),
      )
    },
    onError: toast.failed,
  })
  const cash = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/v1/admin/orders/{order_id}/payment-received', {
          params: { path },
        }),
      ),
    onSuccess: (updated) => saved(updated, t('Payment recorded')),
    onError: toast.failed,
  })
  const refund = useMutation({
    mutationFn: () =>
      unwrap(api.POST('/v1/admin/orders/{order_id}/refunded', { params: { path } })),
    onSuccess: (updated) => saved(updated, t('Refund recorded')),
    onError: toast.failed,
  })
  const retryRefund = useMutation({
    mutationFn: () =>
      unwrap(api.POST('/v1/admin/orders/{order_id}/refund/retry', { params: { path } })),
    onSuccess: (updated) => saved(updated, t('Trying the refund again')),
    onError: toast.failed,
  })

  if (order.isPending) return <Spinner />
  if (order.isError) return <ErrorNote error={order.error} onRetry={() => void order.refetch()} />
  const o = order.data
  const step = nextStep(o)
  const busy = move.isPending || cash.isPending || refund.isPending || retryRefund.isPending
  // The automatic refund of a cancelled online order, if there is one.
  const auto = o.refunds.find((r) => r.reason === 'cancelled')
  const autoBusy = auto !== undefined && ['queued', 'sending', 'started'].includes(auto.status)
  const autoFailed = auto?.status === 'failed'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-display text-2xl font-bold text-evergreen">#{o.order_no}</span>
        <StatusBadge status={o.status} />
        <Badge tone={o.payment_status === 'refund_pending' ? 'bad' : 'neutral'}>{howPaid(o)}</Badge>
        <span className="text-sm text-muted">{when(o.created_at)}</span>
      </div>
      {o.scheduled_for && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {t('Placed while the shop was closed. Start on it when the shop opens:')}{' '}
          <strong>{when(o.scheduled_for)}</strong>.
        </p>
      )}

      <div className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <p className="font-semibold">{o.customer_name ?? t('Customer')}</p>
          {o.customer_phone && (
            <a href={`tel:${o.customer_phone}`} className="text-teal hover:underline">
              {o.customer_phone}
            </a>
          )}
        </div>
        <div>
          <p className="font-semibold">
            {o.fulfillment === 'delivery' ? t('Deliver to') : t('Collected at the shop')}
          </p>
          {addressLines(o.address).map((line) => (
            <p key={line} className="text-muted">
              {line}
            </p>
          ))}
        </div>
      </div>
      {o.notes && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('Note: {note}', { note: o.notes })}
        </p>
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
                {t('Delivery')}
              </td>
              <td className="pt-2 text-right">{rupees(o.delivery_fee_paise)}</td>
            </tr>
          )}
          <tr>
            <td colSpan={2} className="pt-1 text-right font-semibold">
              {t('Total')}
            </td>
            <td className="pt-1 text-right text-base font-bold">{rupees(o.total_paise)}</td>
          </tr>
        </tfoot>
      </table>

      {o.status === 'pending_payment' && (
        <p className="rounded-lg bg-pearl px-3 py-2 text-sm text-muted">
          {t(
            'Waiting for the customer to pay. It becomes a new order by itself when the payment arrives.',
          )}
        </p>
      )}
      {o.payment_status === 'refund_pending' && autoBusy && (
        <p className="rounded-lg bg-mint px-3 py-2 text-sm text-evergreen">
          {auto.status === 'started'
            ? t(
                'Refund of {amount} started in Razorpay. It reaches the customer in about 5 to 7 working days.',
                { amount: rupees(auto.amount_paise) },
              )
            : t('Refunding {amount} to the customer through Razorpay…', {
                amount: rupees(auto.amount_paise),
              })}
        </p>
      )}
      {o.payment_status === 'refund_pending' && autoFailed && (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {t(
            'The automatic refund of {amount} failed: {reason}. Try again, or refund it from the Razorpay dashboard and record it here.',
            { amount: rupees(auto.amount_paise), reason: auto.last_error ?? '' },
          )}
        </p>
      )}
      {auto?.status === 'processed' && (
        <p className="rounded-lg bg-mint px-3 py-2 text-sm text-evergreen">
          {t('{amount} was refunded to the customer through Razorpay.', {
            amount: rupees(auto.amount_paise),
          })}
        </p>
      )}
      {o.refunds
        .filter((r) => r.reason === 'paid_twice')
        .map((r) => (
          <p key={r.created_at} className="rounded-lg bg-pearl px-3 py-2 text-sm text-muted">
            {r.status === 'processed'
              ? t('The customer paid twice. The extra {amount} was refunded.', {
                  amount: rupees(r.amount_paise),
                })
              : r.status === 'failed'
                ? t(
                    'The customer paid twice. Refunding the extra {amount} failed: {reason}. Refund it from the Razorpay dashboard.',
                    { amount: rupees(r.amount_paise), reason: r.last_error ?? '' },
                  )
                : t('The customer paid twice. The extra {amount} is being refunded.', {
                    amount: rupees(r.amount_paise),
                  })}
          </p>
        ))}
      {o.payment_status === 'refund_pending' && !auto && (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {o.payment_method === 'online'
            ? t(
                "{amount} was paid for this cancelled order. Give it back from the payment provider's dashboard, then record it here.",
                { amount: rupees(o.total_paise) },
              )
            : t(
                '{amount} was paid for this cancelled order. Give it back in cash, then record it here.',
                { amount: rupees(o.total_paise) },
              )}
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
            {t('Payment received')}
          </Button>
        )}
        {autoFailed && o.payment_status === 'refund_pending' && staff.can('refunds') && (
          <Button
            variant="primary"
            busy={retryRefund.isPending}
            disabled={busy}
            onClick={() => retryRefund.mutate()}
          >
            {t('Try refund again')}
          </Button>
        )}
        {o.payment_status === 'refund_pending' && !autoBusy && staff.can('refunds') && (
          <Button busy={refund.isPending} disabled={busy} onClick={() => refund.mutate()}>
            {t('Refund made')}
          </Button>
        )}
        {canCancel(o) && (
          <Button variant="danger" disabled={busy} onClick={() => setCancelling(true)}>
            {t('Cancel order')}
          </Button>
        )}
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-teal">{t('History')}</summary>
        <ol className="mt-2 space-y-1 text-muted">
          {o.history.map((event, index) => (
            <li key={index}>
              {when(event.created_at)} ·{' '}
              {event.from_status === event.to_status
                ? (event.note ?? t('Payment'))
                : t(STATUS_LABEL[event.to_status])}{' '}
              <span className="text-faint">{t('by {who}', { who: t(ACTOR[event.actor]) })}</span>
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
    <Dialog title={t('Cancel order #{no}?', { no: orderNo })} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        {t('The customer is told, and the items go back on sale. This cannot be undone.')}
      </p>
      <TextArea
        label={t('Reason (optional)')}
        hint={t("Kept in the order's history.")}
        maxLength={300}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <DialogActions>
        <Button onClick={onClose}>{t('Keep')}</Button>
        <Button variant="danger" busy={busy} onClick={() => onConfirm(note.trim())}>
          {t('Cancel order')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
