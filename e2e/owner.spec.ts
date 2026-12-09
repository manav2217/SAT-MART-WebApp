import { expect, test } from '@playwright/test'
import { addStaff, call, newShop, placeOrder, signIn, token, type Shop } from './support'

let shop: Shop

test.beforeAll(async () => {
  shop = await newShop()
})

test('someone who is not signed in is sent to the sign-in page', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/v1/')) requests.push(request.url())
  })

  await page.goto(`/s/${shop.storeId}/orders`)

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Store dashboard' })).toBeVisible()
  // Nothing was asked of the API without a login.
  expect(requests).toEqual([])

  await page.getByLabel('Development token').fill('not-a-token')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('Paste a token')
})

test('the owner lands on the overview and sees today in numbers', async ({ page }) => {
  await placeOrder(shop, [['Tata Salt', 2]])
  await signIn(page, shop.owner)

  await expect(page).toHaveURL(new RegExp(`/s/${shop.storeId}/overview$`))
  const tile = (label: string) => page.locator('section', { hasText: label }).first()
  await expect(tile('Orders today')).toContainText('1')
  await expect(tile('Sales today')).toContainText('₹54')
  await expect(tile('New orders')).toContainText('1')
  await expect(page.getByRole('heading', { name: 'Best sellers' })).toBeVisible()
  await expect(page.getByText('Tata Salt')).toBeVisible()
  // The menu shows the count of orders waiting.
  await expect(page.getByRole('link', { name: /Orders/ }).getByLabel('1 new')).toBeVisible()
})

test('an order is taken from new to collected, one step at a time', async ({ page }) => {
  const order = await placeOrder(shop, [['Amul Butter', 3]])
  await signIn(page, shop.owner)
  await page.getByRole('link', { name: /^Orders/ }).click()

  await page.getByRole('link', { name: new RegExp(`#${order.order_no}`) }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Amul Butter')
  await expect(dialog).toContainText('₹174')

  for (const [button, status] of [
    ['Confirm order', 'Confirmed'],
    ['Mark packed', 'Packed'],
    ['Ready for pickup', 'Ready for pickup'],
    ['Mark picked up', 'Completed'],
  ] as const) {
    await dialog.getByRole('button', { name: button }).click()
    await expect(dialog.getByText(status, { exact: true }).first()).toBeVisible()
  }
  // Completed: nothing further to do with the order itself, but the cash is still to record.
  await expect(dialog.getByRole('button', { name: 'Cancel order' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Payment received' }).click()
  await expect(dialog.getByText('Cash received', { exact: true })).toBeVisible()

  await dialog.getByText('History').click()
  await expect(dialog.getByRole('listitem')).toHaveCount(6)

  await dialog.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('tab', { name: 'Completed' }).click()
  await expect(page.getByRole('link', { name: new RegExp(`#${order.order_no}`) })).toBeVisible()
})

test('an order is cancelled with a reason, and searching finds it', async ({ page }) => {
  const order = await placeOrder(shop, [['Tata Salt', 1]], { delivery: true, name: 'Bina Shah' })
  await signIn(page, shop.owner)
  await page.goto(`/s/${shop.storeId}/orders`)

  await page.getByLabel('Search orders').fill('bina')
  await page.getByLabel('Search orders').press('Enter')
  await page.getByRole('link', { name: /Bina Shah/ }).click()
  const dialog = page.getByRole('dialog').first()
  await expect(dialog).toContainText('12 Station Road')

  await dialog.getByRole('button', { name: 'Cancel order' }).click()
  const confirm = page.getByRole('dialog', { name: new RegExp(`Cancel order #${order.order_no}`) })
  await confirm.getByLabel('Reason (optional)').fill('Customer did not answer')
  await confirm.getByRole('button', { name: 'Cancel order' }).click()

  await expect(dialog.getByText('Cancelled', { exact: true })).toBeVisible()
  await dialog.getByText('History').click()
  await expect(dialog).toContainText('Customer did not answer')
  const saved = await call<{ status: string }>(
    shop.owner,
    'GET',
    `${shop.admin}/orders/${order.id}`,
  )
  expect(saved.status).toBe('cancelled')
})

test('a new order announces itself while the dashboard is open', async ({ page }) => {
  // Wait for the bell's first load, so the order below arrives after it.
  const firstLoad = page.waitForResponse((response) => response.url().includes('/notifications'))
  await signIn(page, shop.owner)
  await firstLoad

  const order = await placeOrder(shop, [['Tata Salt', 4]], { delivery: true })

  // The dashboard asks the API every 20 seconds.
  const toast = page.getByRole('status').filter({ hasText: `New order #${order.order_no}` })
  await expect(toast).toBeVisible({ timeout: 30_000 })
  await toast.getByRole('button', { name: 'View' }).click()
  await expect(page.getByRole('dialog')).toContainText(`#${order.order_no}`)
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

  await page.getByRole('button', { name: /Notifications, \d+ unread/ }).click()
  await page.getByRole('button', { name: 'Mark all read' }).click()
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible()
})

test('items, categories and settings are edited and stay changed', async ({ page }) => {
  await signIn(page, shop.owner)

  await page.getByRole('link', { name: 'Categories' }).click()
  await page.getByRole('button', { name: 'New category' }).click()
  await page.getByLabel('Name shown in app').fill('Snacks')
  await page.getByLabel('Sort order').fill('3')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: /Snacks/ })).toBeVisible()

  await page.getByRole('link', { name: 'Items' }).click()
  await page.getByRole('button', { name: 'Add item' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('Lays Classic')
  await dialog.getByLabel('Selling price ₹').fill('abc')
  await expect(dialog.getByText('Enter an amount like 27.50')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()
  await dialog.getByLabel('Selling price ₹').fill('20')
  await dialog.getByLabel('Stock').fill('60')
  await dialog.getByLabel('Category').selectOption({ label: 'Snacks' })
  await dialog.getByLabel('Show in "Best offers"').check()
  await dialog.getByRole('button', { name: 'Save' }).click()
  const row = page.getByRole('button', { name: /Lays Classic/ })
  await expect(row).toContainText('₹20')
  await expect(row).toContainText('Offer')

  await page.getByLabel('Search items').fill('lays')
  await page.getByLabel('Search items').press('Enter')
  await expect(page.getByRole('button', { name: /Tata Salt/ })).toHaveCount(0)
  await row.click()
  await page.getByRole('dialog').getByLabel('Visible in customer app').uncheck()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(row).toContainText('Hidden')
  // Customers no longer see it.
  const catalogue = await call<{ items: { name: string }[] }>(
    'anyone',
    'GET',
    `/v1/stores/${shop.storeId}/items`,
  )
  expect(catalogue.items.map((item) => item.name)).not.toContain('Lays Classic')

  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Delivery fee ₹').fill('25')
  await page.getByLabel('Delivery pincodes').fill('388001, 3880')
  await expect(page.getByText('Each pincode is 6 digits')).toBeVisible()
  await page.getByLabel('Delivery pincodes').fill('388001, 388120')
  await page.getByLabel('Store pickup').uncheck()
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Delivery fee ₹')).toHaveValue('25')
  await expect(page.getByLabel('Delivery pincodes')).toHaveValue('388001, 388120')
  await expect(page.getByLabel('Store pickup')).not.toBeChecked()
})

test('the owner invites someone, who joins; then changes their role and removes them', async ({
  page,
  browser,
}) => {
  const email = `kiran-${Date.now()}@example.in`
  await signIn(page, shop.owner)
  await page.getByRole('link', { name: 'Staff' }).click()
  await page.getByRole('button', { name: 'Invite' }).click()
  await page.getByRole('dialog').getByLabel('Email').fill(email)
  await page.getByRole('dialog').getByLabel('Role').selectOption('delivery')
  await page.getByRole('dialog').getByRole('button', { name: 'Invite' }).click()
  // The link to send is shown once.
  const link = await page.getByRole('dialog').getByLabel('Invitation link').inputValue()
  expect(link).toMatch(/\/\?invite=[\w-]+$/)
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText(email, { exact: true })).toBeVisible()

  // The invited person, in their own browser: they open the link, then sign in.
  const theirs = await browser.newContext()
  const kiran = await theirs.newPage()
  await kiran.goto(link)
  await signIn(kiran, token(`kiran-${Date.now()}`, email))
  await expect(kiran.getByRole('heading', { name: 'Join a store' })).toBeVisible()
  await expect(kiran.getByLabel('Invitation code')).not.toHaveValue('')
  await kiran.getByRole('button', { name: 'Accept' }).click()
  await expect(kiran).toHaveURL(/\/deliveries$/)
  await theirs.close()

  await page.reload()
  const member = page.getByRole('listitem').filter({ hasText: email })
  await expect(member.getByLabel(/Role of/)).toHaveValue('delivery')
  await member.getByLabel(/Role of/).selectOption('staff')
  await expect(page.getByRole('status').filter({ hasText: 'Role changed to Staff' })).toBeVisible()

  page.once('dialog', (dialog) => void dialog.accept())
  await member.getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText(email, { exact: true })).toHaveCount(0)
  // The owner cannot change or remove themself.
  const me = page.getByRole('listitem').filter({ hasText: '(you)' })
  await expect(me.getByRole('button', { name: 'Remove' })).toHaveCount(0)
  await expect(me.getByRole('combobox')).toHaveCount(0)
})

test('a key for the shop computer is shown once', async ({ page }) => {
  await signIn(page, shop.owner)
  await page.getByRole('link', { name: 'Sync' }).click()
  await expect(page.getByText('No sync has run yet')).toBeVisible()

  await page.getByRole('button', { name: 'New key' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Create key' }).click()
  const key = await page.getByRole('dialog').locator('code').innerText()
  expect(key).toMatch(/^sm_agent_[0-9a-f]{12}_[0-9a-f]{64}$/)
  await page.getByRole('button', { name: 'I have saved it' }).click()

  // The list never shows the whole key again.
  await expect(page.getByText('Shop PC')).toBeVisible()
  await expect(page.getByText(key)).toHaveCount(0)
  const identity = await call<{ store_id: string }>(key, 'GET', '/v1/agent/whoami')
  expect(identity.store_id).toBe(shop.storeId)
})

test('staff and managers see only what their role allows', async ({ page }) => {
  const staff = await addStaff(shop, 'staff')
  await signIn(page, staff.jwt)

  const menu = page.getByRole('navigation', { name: 'Sections' })
  await expect(menu.getByRole('link')).toHaveText([
    'Overview',
    /Orders/,
    'Items',
    'Categories',
    'Banners',
    'Sync',
  ])
  // Typing the address of a page that is not theirs gets a refusal from the API, not the data.
  await page.goto(`/s/${shop.storeId}/staff`)
  await expect(page.getByRole('alert')).toContainText('Your role does not allow this')
  // A store they do not work at does not exist for them.
  await page.goto('/s/00000000-0000-7000-8000-000000000000/overview')
  await expect(page.getByText('Store not found')).toBeVisible()
})

test('a banner is added with a picture, and customers get it', async ({ page }) => {
  await signIn(page, shop.owner)
  await page.getByRole('link', { name: 'Banners' }).click()
  await expect(page.getByText('No banners yet')).toBeVisible()

  await page.getByRole('button', { name: 'New banner' }).click()
  const dialog = page.getByRole('dialog', { name: 'New banner' })
  // Nothing to save until there is a picture.
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()
  await dialog.getByLabel('Picture file').setInputFiles('public/favicon.png')
  await expect(dialog.getByRole('button', { name: 'Change picture' })).toBeVisible()
  await dialog.getByLabel('Title (optional)').fill('Diwali offers')
  await dialog.getByRole('button', { name: 'Save' }).click()

  const card = page.getByRole('button', { name: /Diwali offers/ })
  await expect(card).toBeVisible()
  // The picture really loads from where the API put it.
  const picture = card.locator('img')
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeGreaterThan(0)

  const shown = await call<{ title: string; image_url: string }[]>(
    'anyone',
    'GET',
    `/v1/stores/${shop.storeId}/banners`,
  )
  expect(shown.map((banner) => banner.title)).toEqual(['Diwali offers'])
})
