import { expect, test } from '@playwright/test'
import { addStaff, call, newShop, placeOrder, setStatus, signIn, type Shop } from './support'

let shop: Shop

test.beforeAll(async () => {
  shop = await newShop()
})

test('a delivery person takes an order out, hands it over and records the cash', async ({
  page,
}) => {
  const rider = await addStaff(shop, 'delivery')
  const order = await placeOrder(shop, [['Tata Salt', 2]], { delivery: true, name: 'Chitra Rao' })
  const pickup = await placeOrder(shop, [['Amul Butter', 1]])
  await setStatus(shop, order.id, 'confirmed', 'packed')
  await setStatus(shop, pickup.id, 'confirmed', 'packed')

  await signIn(page, rider.jwt)

  // Straight to the only page they have; no menu, no notification bell.
  await expect(page).toHaveURL(/\/deliveries$/)
  await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('link')).toHaveText([
    'Deliveries',
  ])
  await expect(page.getByRole('button', { name: /Notifications/ })).toHaveCount(0)

  const ready = page.getByRole('region', { name: 'Ready to take out' })
  await expect(ready).toContainText(`#${order.order_no}`)
  await expect(ready).toContainText('Chitra Rao')
  await expect(ready).toContainText('12 Station Road')
  await expect(ready).toContainText('Collect ₹54')
  // A pickup order is not a delivery.
  await expect(page.getByText(`#${pickup.order_no}`)).toHaveCount(0)
  // Cash cannot be recorded before leaving.
  await expect(ready.getByRole('button', { name: /Cash received/ })).toHaveCount(0)

  await ready.getByRole('button', { name: 'Start delivery' }).click()
  const out = page.getByRole('region', { name: 'On the way' })
  await expect(out).toContainText(`#${order.order_no}`)
  await out.getByRole('button', { name: 'Delivered' }).click()

  const done = page.getByRole('region', { name: 'Delivered in the last day' })
  await expect(done).toContainText(`#${order.order_no}`)
  await done.getByRole('button', { name: 'Cash received ₹54' }).click()
  await expect(done).toContainText('Paid')
  await expect(done.getByRole('button')).toHaveCount(0)

  const saved = await call<{ status: string; payment_status: string }>(
    shop.owner,
    'GET',
    `${shop.admin}/orders/${order.id}`,
  )
  expect(saved).toMatchObject({ status: 'completed', payment_status: 'paid' })

  // The rest of the dashboard is closed to them.
  await page.goto(`/s/${shop.storeId}/orders`)
  await expect(page.getByRole('alert')).toContainText('Your role does not allow this')
})
