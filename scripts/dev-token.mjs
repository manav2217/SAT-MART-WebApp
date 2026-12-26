// Makes a login token for local testing without Supabase: only an API started
// with backend/docker-compose.test.yml accepts it, and only a dashboard started
// with `npm run dev:test` asks for one. Useless against any real deployment.
//   npm run dev:token -- <user> [mobile number]
// The number is what staff invitations match, e.g. 9876543210.
import { createHmac } from 'node:crypto'

const SECRET = process.env.LOCAL_JWT_SECRET ?? 'local-development-secret-not-used-anywhere-else'
const [subject, mobile] = process.argv.slice(2)
if (!subject) {
  console.error('usage: npm run dev:token -- <user> [mobile number]')
  process.exit(1)
}
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const now = Math.floor(Date.now() / 1000)
const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
  sub: subject,
  aud: 'authenticated',
  iat: now,
  exp: now + 12 * 3600,
  // Supabase writes the number as 919876543210.
  ...(mobile ? { phone: `91${mobile.replace(/\D/g, '').slice(-10)}` } : {}),
})}`
console.log(`${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`)
