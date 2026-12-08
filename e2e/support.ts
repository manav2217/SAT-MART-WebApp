/** Helpers for the browser tests: a fresh shop per test file, tokens, and API shortcuts. */
import { execFileSync } from 'node:child_process'
import { createHmac, randomUUID } from 'node:crypto'
import path from 'node:path'
import { expect, type Page } from '@playwright/test'

const API = process.env.LOCAL_API_URL ?? 'http://localhost:8000'
const SECRET = process.env.LOCAL_JWT_SECRET ?? 'local-development-secret-not-used-anywhere-else'
const BACKEND = process.env.BACKEND_DIR ?? path.resolve(import.meta.dirname, '../../backend')

/** A token the local API accepts (see backend/docker-compose.yml). */
export function token(subject: string, email?: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sub: subject,
    aud: 'authenticated',
    iat: now,
    exp: now + 3600,
    ...(email ? { email } : {}),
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
  storeId: string
  owner: string
  admin: string
  items: Record<string, string>
}

/** Onboards a new business in the local API and puts a few items on sale. */
export async function newShop(): Promise<Shop> {
  const slug = `e2e-${randomUUID().slice(0, 8)}`
  const owner = `owner-${slug}`
  const out = execFileSync(
    'docker',
    ['compose', 'exec', '-T', 'api', 'python', '-m', 'app.cli', 'create-tenant'].concat([
      '--name',
      'Test Mart',
      '--slug',
      slug,
      '--owner-subject',
      owner,
    ]),
    { cwd: BACKEND, encoding: 'utf8' },
  )
  const storeId = /store_id\s+(\S+)/.exec(out)?.[1]
  if (!storeId) throw new Error(`could not create a shop: ${out}`)
  const admin = `/v1/admin/stores/${storeId}`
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
  return { storeId, owner, admin, items }
}

/** Adds a staff member the way a real one joins: invited by email, then accepts. */
export async function addStaff(
  shop: Shop,
  role: string,
): Promise<{ subject: string; jwt: string }> {
  const subject = `${role}-${randomUUID().slice(0, 8)}`
  const email = `${subject}@example.in`
  await call(shop.owner, 'POST', `${shop.admin}/invitations`, { email, role })
  const jwt = token(subject, email)
  const mine = await call<{ id: string }[]>(jwt, 'GET', '/v1/me/invitations')
  await call(jwt, 'POST', `/v1/me/invitations/${mine[0]?.id}/accept`)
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
    `/v1/stores/${shop.storeId}/orders`,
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
