/** Helpers for the browser tests: an empty shop per test file, tokens, and API shortcuts. */
import { execFileSync } from 'node:child_process'
import { createHmac, randomUUID } from 'node:crypto'
import path from 'node:path'
import { expect, type Page } from '@playwright/test'

const API = process.env.LOCAL_API_URL ?? 'http://localhost:8000'
const SECRET = process.env.LOCAL_JWT_SECRET ?? 'local-development-secret-not-used-anywhere-else'
const BACKEND = process.env.BACKEND_DIR ?? path.resolve(import.meta.dirname, '../../backend')

/** A token the local API accepts (see backend/docker-compose.yml). */
/** `mobile`: ten digits, put in the token the way Supabase writes it (91…). */
export function token(subject: string, mobile?: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sub: subject,
    aud: 'authenticated',
    iat: now,
    exp: now + 3600,
    ...(mobile ? { phone: `91${mobile}` } : {}),
  })}`
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`
}

/** A ready-made token or agent key, as opposed to a user's subject to make a token for. */
const isCredential = (who: string) => who.includes('.') || who.startsWith('sm_agent_')

export async function call<T = unknown>(
  who: string,
  method: string,
  url: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  const response = await fetch(API + url, {
    method,
    headers: {
      Authorization: `Bearer ${isCredential(who) ? who : token(who)}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${method} ${url} → ${response.status}: ${text}`)
  return (text ? JSON.parse(text) : null) as T
}

export type Shop = {
  owner: string
  admin: string
  items: Record<string, string>
}

/** Everything the shop holds, emptied before each test file. Only ever the local database. */
const RESET_SQL = `
TRUNCATE app.refunds, app.order_events, app.order_items, app.payments, app.orders, app.order_counters,
  app.staff_notices, app.outbox_events, app.device_tokens, app.app_errors,
  app.sync_runs, app.agent_keys, app.banners, app.items, app.categories,
  app.invitations, app.memberships, app.addresses, app.users;
DELETE FROM app.shop_settings;
INSERT INTO app.shop_settings (id) VALUES (1);
`

/** Empties the local shop, makes a new owner and puts a few items on sale. */
export async function newShop(): Promise<Shop> {
  const owner = `owner-e2e-${randomUUID().slice(0, 8)}`
  const compose = (...args: string[]) =>
    execFileSync('docker', ['compose', 'exec', '-T', ...args], { cwd: BACKEND, encoding: 'utf8' })
  compose('db', 'psql', '-U', 'satmart', '-d', 'satmart', '-v', 'ON_ERROR_STOP=1', '-c', RESET_SQL)
  compose(
    'api',
    'python',
    '-m',
    'app.cli',
    'setup-shop',
    '--name',
    'Test Mart',
    '--owner-subject',
    owner,
  )
  const admin = '/v1/admin'
  const items: Record<string, string> = {}
  for (const [name, price, stock] of [
    ['Tata Salt', 2700, '100'],
    ['Amul Butter', 5800, '25'],
  ] as const) {
    const item = await call<{ id: string }>(owner, 'POST', `${admin}/items`, {
      name,
      price_paise: price,
      stock,
    })
    items[name] = item.id
  }
  return { owner, admin, items }
}

/** A made-up mobile number nobody else in the test run has. */
export function newMobile(): string {
  return `9${String(Date.now()).slice(-6)}${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`
}

/** Adds a staff member the way a real one joins: invited by mobile number, then accepts. */
export async function addStaff(
  shop: Shop,
  role: string,
): Promise<{ subject: string; jwt: string }> {
  const subject = `${role}-${randomUUID().slice(0, 8)}`
  const mobile = newMobile()
  const { id, code } = await call<{ id: string; code: string }>(
    shop.owner,
    'POST',
    `${shop.admin}/invitations`,
    { phone: mobile, role },
  )
  const jwt = token(subject, mobile)
  await call(jwt, 'POST', `/v1/me/invitations/${id}/accept`, { code })
  return { subject, jwt }
}

type Placed = { id: string; order_no: number }

export async function placeOrder(
  shop: Shop,
  lines: [item: string, qty: number][],
  options: { delivery?: boolean; customer?: string; name?: string } = {},
): Promise<Placed> {
  const customer = options.customer ?? `customer-${randomUUID().slice(0, 8)}`
  let addressId: string | undefined
  if (options.delivery) {
    const address = await call<{ id: string }>(customer, 'POST', '/v1/me/addresses', {
      recipient_name: options.name ?? 'Asha Patel',
      phone: '9876543210',
      line1: '12 Station Road',
      city: 'Anand',
      pincode: '388001',
    })
    addressId = address.id
  }
  return call<Placed>(
    customer,
    'POST',
    '/v1/orders',
    {
      items: lines.map(([name, qty]) => ({ item_id: shop.items[name], qty })),
      fulfillment: options.delivery ? 'delivery' : 'pickup',
      payment_method: 'cod',
      address_id: addressId,
    },
    { 'Idempotency-Key': randomUUID() },
  )
}

export async function setStatus(shop: Shop, orderId: string, ...statuses: string[]): Promise<void> {
  for (const status of statuses) {
    await call(shop.owner, 'POST', `${shop.admin}/orders/${orderId}/status`, { status })
  }
}

/** Signs in through the sign-in page, as a person would. */
export async function signIn(page: Page, who: string, email?: string): Promise<void> {
  await page.goto('/')
  await page.getByLabel('Development token').fill(who.includes('.') ? who : token(who, email))
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).not.toHaveURL(/login/)
}
