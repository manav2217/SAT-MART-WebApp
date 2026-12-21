import { describe, expect, it } from 'vitest'
import {
  addressLines,
  canCancel,
  cashIsDue,
  howPaid,
  nextStep,
  ORDER_FILTERS,
  STATUS_LABEL,
  type OrderStatus,
} from './orders'

type Common = Parameters<typeof nextStep>[0]
const order = (over: Partial<Common> = {}): Common => ({
  status: 'placed',
  fulfillment: 'pickup',
  payment_method: 'cod',
  payment_status: 'pending',
  ...over,
})

/** Follows the "next step" button until there is none. */
function walk(fulfillment: Common['fulfillment']): OrderStatus[] {
  const seen: OrderStatus[] = []
  let status: OrderStatus | undefined = 'placed'
  while (status) {
    seen.push(status)
    status = nextStep(order({ status, fulfillment }))?.status
  }
  return seen
}

describe('nextStep', () => {
  it('walks a pickup order to completed', () => {
    expect(walk('pickup')).toEqual([
      'placed',
      'confirmed',
      'packed',
      'ready_for_pickup',
      'completed',
    ])
  })

  it('walks a delivery order to completed', () => {
    expect(walk('delivery')).toEqual([
      'placed',
      'confirmed',
      'packed',
      'out_for_delivery',
      'completed',
    ])
  })

  it('offers nothing where staff cannot move the order', () => {
    for (const status of ['pending_payment', 'completed', 'cancelled'] as const) {
      expect(nextStep(order({ status }))).toBeNull()
    }
  })

  it('names the last step by how the order is handed over', () => {
    expect(nextStep(order({ status: 'ready_for_pickup' }))?.label).toBe('Mark picked up')
    expect(nextStep(order({ status: 'out_for_delivery', fulfillment: 'delivery' }))?.label).toBe(
      'Mark delivered',
    )
  })
})

describe('canCancel', () => {
  it('is everything that has not ended', () => {
    const open = (Object.keys(STATUS_LABEL) as OrderStatus[]).filter((status) =>
      canCancel(order({ status })),
    )
    expect(open).toEqual([
      'pending_payment',
      'placed',
      'confirmed',
      'packed',
      'out_for_delivery',
      'ready_for_pickup',
    ])
  })
})

describe('cashIsDue', () => {
  it('is cash orders not yet paid, completed ones included', () => {
    expect(cashIsDue(order())).toBe(true)
    expect(cashIsDue(order({ status: 'completed' }))).toBe(true)
  })

  it('is not paid, cancelled or online orders', () => {
    expect(cashIsDue(order({ payment_status: 'paid' }))).toBe(false)
    expect(cashIsDue(order({ status: 'cancelled' }))).toBe(false)
    expect(cashIsDue(order({ payment_method: 'online' }))).toBe(false)
    expect(cashIsDue(order({ payment_method: 'online', status: 'pending_payment' }))).toBe(false)
  })
})

describe('howPaid', () => {
  it('puts a refund before everything else', () => {
    expect(howPaid(order({ payment_method: 'online', payment_status: 'refund_pending' }))).toBe(
      'Refund due',
    )
    expect(howPaid(order({ payment_status: 'refunded' }))).toBe('Refunded')
  })

  it('tells cash from online, and paid from not', () => {
    expect(howPaid(order())).toBe('Pay at the shop')
    expect(howPaid(order({ fulfillment: 'delivery' }))).toBe('Cash on delivery')
    expect(howPaid(order({ payment_status: 'paid' }))).toBe('Cash received')
    expect(howPaid(order({ payment_method: 'online', payment_status: 'paid' }))).toBe('Paid online')
    expect(howPaid(order({ payment_method: 'online' }))).toBe('Online, not paid')
  })
})

describe('ORDER_FILTERS', () => {
  it('puts every status staff work with under exactly one filter', () => {
    const filed = ORDER_FILTERS.flatMap((filter) => filter.statuses).sort()
    const all = (Object.keys(STATUS_LABEL) as OrderStatus[])
      .filter((status) => status !== 'pending_payment')
      .sort()
    expect(filed).toEqual(all)
  })
})

describe('addressLines', () => {
  it('leaves out what is missing', () => {
    expect(addressLines(null)).toEqual([])
    expect(
      addressLines({ line1: '12 Station Road', line2: '', city: 'Anand', pincode: '388001' }),
    ).toEqual(['12 Station Road', 'Anand 388001'])
    expect(addressLines({ line1: 'Shop 4', landmark: 'Near the temple', pincode: 388001 })).toEqual(
      ['Shop 4', 'Near the temple'],
    )
  })
})
