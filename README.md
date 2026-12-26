# SAT MART web dashboard

The dashboard SAT MART's staff use in a browser: orders, deliveries, items,
categories, banners, staff, sync and shop settings. It talks only to the SAT MART API
(the `backend` repository); it has no database access of its own.

React 19, TypeScript, Vite, Tailwind, TanStack Query and Router. Sign-in is
Supabase Auth in production.

How it fits with the API and the app:
[ARCHITECTURE.md](https://github.com/manav2217/SAT-MART-Backend/blob/main/ARCHITECTURE.md).
API reference: Swagger on the local API, http://localhost:8000/docs.

## Run locally

You need Node 22 (`nvm use`), Docker, and a **test** Supabase project with
phone sign-in (not the production one). Sign-in works exactly as in
production: mobile number and SMS code. Supabase's test phone numbers
(Authentication > Providers > Phone) give a fixed code with no SMS sent.

1. Start the API, in the `backend` repository, as its README says (it needs
   the same test Supabase project).

2. In this repository, make a file named `.env.local` (never committed) with
   your test project's values, from Supabase > Project Settings > API:

   ```
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<the publishable key, sb_publishable_...>
   ```

3. Start the dashboard:

   ```bash
   npm install
   ```

   ```bash
   npm run dev
   ```

4. Open <http://localhost:5173> and sign in with your number. The first time,
   make yourself the owner (backend README, "Run locally"); after that, invite
   others by number on the Staff page.

Everyone signs in with their mobile number and an SMS code. Owners and
managers can also set a password from the menu and sign in with it.

### Without Supabase: test tokens

To try everything except the sign-in screens with no Supabase project, sign in
with a test token instead, as the automated browser tests (`npm run e2e`) do:

```bash
cd ../backend && docker compose -f docker-compose.yml -f docker-compose.test.yml up -d --build
```

```bash
npm run dev:test
```

```bash
npm run dev:token -- <user> [mobile number]
```

Paste the printed token into the "Test token" box. The user becomes owner
with the backend's `setup-shop --owner-subject <user>`; the mobile number is
what staff invitations match. Only `npm run dev:test` asks for a token and
only an API started with `docker-compose.test.yml` accepts one: no build
accepts that mode, so it can never reach the live dashboard.

## Configuration

Read at build time. Set them in the shell or the host's build settings.

| Variable                        | Needed        | What it is                                                                                                                                      |
| ------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_URL`                  | in production | Address of the API, e.g. `https://api.example.in`. Empty in development: the dev server passes `/v1` and `/media` on to `http://localhost:8000` |
| `VITE_SUPABASE_URL`             | always        | The Supabase project's address (a test project locally)                                                                                         |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | always        | The project's publishable (anon) key. Public by design; never the service key                                                                   |
| `VITE_AUTH_MODE`                | no            | `supabase` (default). `test`: test tokens, local only (`npm run dev:test`)                                                                      |
| `VITE_APP_VERSION`              | no            | Not used yet (the dashboard does not send error reports)                                                                                        |
| `LOCAL_API_URL`                 | no            | Where the dev server finds the local API. Default `http://localhost:8000`                                                                       |

In production the API must also be told to accept calls from the dashboard's
address: set `CORS_ORIGINS` on the API (see the backend README).

## Checks

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run e2e
```

- `npm test` - unit tests (Vitest): money and time formatting, order rules, roles, the API client.
- `npm run e2e` - browser tests (Playwright) that click through every screen
  against the real local API. The API must be running (`docker compose up` in
  `backend`). **Each test file empties the local database's shop data** (items,
  orders, staff, settings) and sets the shop up again as "Test Mart", so run
  `setup-shop` again afterwards if you want your own local data back. It only
  ever touches the Docker database. First time only: `npx playwright install chromium`.

CI runs all of these. Its browser tests use the API built from the backend
repository's `main`.

## When the API changes

The dashboard's types for every request and response are generated from the
API's own description, so a call the API does not offer fails to compile.

1. In `backend/api`, write the description out:

   ```bash
   DATABASE_URL=postgresql+asyncpg://unused/unused uv run python -c "import json; from app.main import create_app; print(json.dumps(create_app().openapi(), indent=2))" > ../../web/openapi.json
   ```

2. Here:

   ```bash
   npm run api:types
   ```

3. Fix what no longer compiles.

## Layout

```
src/
  api/       client.ts (the one way to call the API), schema.d.ts (generated)
  auth/      sign-in behind one interface: supabase.ts, local.ts
  app/       router, the shell (menu, account), the signed-in person's staff role
  screens/   one file per page
  lib/       formatting, order rules, roles - no React
  i18n/      English and Gujarati (gu.ts)
  ui/        the few shared building blocks
e2e/         browser tests
```

## English and Gujarati

The switch in the top bar (and on the sign-in page) changes the language; each
person's choice is kept on their device. Write text in English inside `t('…')`
(or `msg('…')` for text kept in a constant and shown later with `t(value)`),
then add the Gujarati to `src/i18n/gu.ts`. `npm test` fails if any text has no
Gujarati, or if a `{placeholder}` differs between the two.

Not translated: item, category and customer names (shown as typed), and
messages written by the API, apart from the common ones listed in `gu.ts`.

Roles decide what the menu shows (`src/lib/roles.ts`), but only to hide what
would be refused: the API checks every request itself.

## Deploy

The dashboard is a static site on Cloudflare Pages (project `satmart-dashboard`).
With the three public `VITE_` values set in the shell:

```bash
scripts/deploy.sh preview
```

builds a test copy at `https://preview.satmart-dashboard.pages.dev`, and

```bash
scripts/deploy.sh
```

replaces the live dashboard at `https://satmart-dashboard.pages.dev`. The API's
`CORS_ORIGINS` must list whichever of these addresses is in use.

The build writes a Content-Security-Policy into `dist/_headers` that lets the
dashboard talk only to `VITE_API_URL` and `VITE_SUPABASE_URL`. If the API's
`MEDIA_PUBLIC_BASE_URL` is on another address, also set `MEDIA_URL` to it, or
images will not show.

The script type-checks and runs the unit tests first, and asks you to log in to
Cloudflare the first time. It needs Wrangler, which is not installed yet: run
`npm install --save-dev --save-exact wrangler@4` once and commit it.

## Not done yet

- Browser push notifications. The bell and the "new order" message work by
  asking the API every 20 seconds while the dashboard is open.
