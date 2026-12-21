import type { components } from '../api/schema'
import { msg, t } from '../i18n'

type S = components['schemas']
export type OrderStatus = S['OrderStatus']
export type Order = S['StaffOrderOut']
export type OrderSummary = S['StaffOrderSummary']

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: msg('Awaiting payment'),
  placed: msg('New'),
  confirmed: msg('Confirmed'),
  packed: msg('Packed'),
  out_for_delivery: msg('Out for delivery'),
  ready_for_pickup: msg('Ready for pickup'),
  completed: msg('Completed'),
  cancelled: msg('Cancelled'),
}

type Common = Pick<OrderSummary, 'status' | 'fulfillment' | 'payment_method' | 'payment_status'>

/** The one step forward from here, and what the button for it says. */
export function nextStep(order: Common): { status: OrderStatus; label: string } | null {
  const delivery = order.fulfillment === 'delivery'
  switch (order.status) {
    case 'placed':
      return { status: 'confirmed', label: t('Confirm order') }
    case 'confirmed':
      return { status: 'packed', label: t('Mark packed') }
    case 'packed':
      return delivery
        ? { status: 'out_for_delivery', label: t('Send out for delivery') }
        : { status: 'ready_for_pickup', label: t('Ready for pickup') }
    case 'out_for_delivery':
      return { status: 'completed', label: t('Mark delivered') }
    case 'ready_for_pickup':
      return { status: 'completed', label: t('Mark picked up') }
    default:
      return null
  }
}

export function canCancel(order: Common): boolean {
  return order.status !== 'completed' && order.status !== 'cancelled'
}

export function cashIsDue(order: Common): boolean {
  return (
    order.payment_method === 'cod' &&
    order.payment_status === 'pending' &&
    order.status !== 'cancelled' &&
    order.status !== 'pending_payment'
  )
}

export function howPaid(order: Common): string {
  if (order.payment_status === 'refund_pending') return t('Refund due')
  if (order.payment_status === 'refunded') return t('Refunded')
  if (order.payment_method === 'online') {
    return order.payment_status === 'paid' ? t('Paid online') : t('Online, not paid')
  }
  if (order.payment_status === 'paid') return t('Cash received')
  return order.fulfillment === 'pickup' ? t('Pay at the shop') : t('Cash on delivery')
}

/** The filters above the order list. `statuses` empty means every status. */
export const ORDER_FILTERS: { key: string; label: string; statuses: OrderStatus[] }[] = [
  { key: 'new', label: msg('New'), statuses: ['placed'] },
  { key: 'preparing', label: msg('Preparing'), statuses: ['confirmed', 'packed'] },
  {
    key: 'on-the-way',
    label: msg('On the way'),
    statuses: ['out_for_delivery', 'ready_for_pickup'],
  },
  { key: 'done', label: msg('Completed'), statuses: ['completed'] },
  { key: 'cancelled', label: msg('Cancelled'), statuses: ['cancelled'] },
  { key: 'all', label: msg('All'), statuses: [] },
]

export function addressLines(address: Order['address']): string[] {
  if (!address) return []
  const text = (key: string) => (typeof address[key] === 'string' ? address[key] : '')
  return [
    text('line1'),
    text('line2'),
    text('landmark'),
    [text('city'), text('pincode')].filter(Boolean).join(' '),
  ].filter(Boolean)
}
