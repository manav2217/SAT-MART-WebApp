import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPin, Phone } from 'lucide-react'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
import { LIVE } from '../app/shop'
import { qty, rupees } from '../lib/format'
import { addressLines } from '../lib/orders'
import { Badge, Button, Card, Empty, ErrorNote, PageHeader, Spinner } from '../ui/kit'
import { useToast } from '../ui/toast'
import { msg, t } from '../i18n'

type Delivery = components['schemas']['OrderOut']
type Action = components['schemas']['DeliveryAction']

const GROUPS: { title: string; status: Delivery['status']; empty: string }[] = [
  { title: msg('Ready to take out'), status: 'packed', empty: msg('Nothing is waiting.') },
  { title: msg('On the way'), status: 'out_for_delivery', empty: msg('Nothing is out.') },
  { title: msg('Delivered in the last day'), status: 'completed', empty: msg('Nothing yet.') },
]

export function Deliveries() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const key = ['shop', 'deliveries']
  const deliveries = useQuery({
    queryKey: key,
    queryFn: () => unwrap(api.GET('/v1/admin/deliveries')),
    refetchInterval: LIVE,
  })
  const act = useMutation({
    mutationFn: (change: { orderId: string; action: Action }) =>
      unwrap(
        api.POST('/v1/admin/deliveries/{order_id}', {
          params: { path: { order_id: change.orderId } },
          body: { action: change.action },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
    onError: (error) => {
      toast.failed(error)
      void queryClient.invalidateQueries({ queryKey: key })
    },
  })

  if (deliveries.isPending) return <Spinner />
  if (deliveries.isError) {
    return <ErrorNote error={deliveries.error} onRetry={() => void deliveries.refetch()} />
  }
  const doing = (order: Delivery, action: Action) =>
    act.isPending && act.variables.orderId === order.id && act.variables.action === action

  return (
    <>
      <PageHeader title={t('Deliveries')} />
      <div className="space-y-6">
        {GROUPS.map((group) => {
          const orders = deliveries.data.filter((order) => order.status === group.status)
          return (
            <section key={group.status} aria-label={t(group.title)}>
              <h2 className="mb-2 text-lg font-bold">
                {t(group.title)} ({orders.length})
              </h2>
              {orders.length === 0 ? (
                <Card>
                  <Empty title={t(group.empty)} />
                </Card>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {orders.map((order) => {
                    const cashDue =
                      order.payment_method === 'cod' && order.payment_status === 'pending'
                    return (
                      <Card key={order.id} className="space-y-3 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xl font-bold text-evergreen">
                            #{order.order_no}
                          </span>
                          <Badge tone={cashDue ? 'warn' : 'good'}>
                            {cashDue
                              ? t('Collect {amount}', { amount: rupees(order.total_paise) })
                              : t('Paid')}
                          </Badge>
                        </div>
                        <div className="text-sm">
                          <p className="font-semibold">{order.customer_name ?? t('Customer')}</p>
                          <p className="flex gap-1.5 text-muted">
                            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                            {addressLines(order.address).join(', ')}
                          </p>
                          {order.customer_phone && (
                            <a
                              href={`tel:${order.customer_phone}`}
                              className="mt-1 inline-flex items-center gap-1.5 font-semibold text-teal"
                            >
                              <Phone className="size-4" aria-hidden />
                              {order.customer_phone}
                            </a>
                          )}
                        </div>
                        {order.notes && (
                          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                            {t('Note: {note}', { note: order.notes })}
                          </p>
                        )}
                        <p className="text-sm text-muted">
                          {order.items.map((line) => `${qty(line.qty)} × ${line.name}`).join(', ')}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {order.status === 'packed' && (
                            <Button
                              variant="primary"
                              busy={doing(order, 'out_for_delivery')}
                              onClick={() =>
                                act.mutate({ orderId: order.id, action: 'out_for_delivery' })
                              }
                            >
                              {t('Start delivery')}
                            </Button>
                          )}
                          {order.status === 'out_for_delivery' && (
                            <Button
                              variant="primary"
                              busy={doing(order, 'delivered')}
                              onClick={() => act.mutate({ orderId: order.id, action: 'delivered' })}
                            >
                              {t('Delivered')}
                            </Button>
                          )}
                          {cashDue && order.status !== 'packed' && (
                            <Button
                              busy={doing(order, 'cash_received')}
                              onClick={() =>
                                act.mutate({ orderId: order.id, action: 'cash_received' })
                              }
                            >
                              {t('Cash received {amount}', { amount: rupees(order.total_paise) })}
                            </Button>
                          )}
                        </div>
                      </Card>
                    )
                  })}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}
