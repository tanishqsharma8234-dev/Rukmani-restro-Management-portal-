# Rukmani Restro & Hotel — Management Portal (Website 2)

Private staff operations portal for Rukmani Restro & Hotel (Janak Vihar, Apex
University, Achrol, Rajasthan 303002). This is a **standalone application** —
the public guest website (Website 1) is a separate project and is **not**
included here.

## Stack

- **Next.js 16** (App Router, Turbopack) + React 19 + TypeScript
- **Tailwind CSS 4**
- **Supabase** (`@supabase/ssr` / `@supabase/supabase-js`) — cloud database target
- Zero-config **JSON file engine** (`lib/pms-store.ts`) for local development
  when Supabase env vars are absent

## Features

- **Live 18-room status board** (101–104 · 201–205 · 301–309) — GREEN available /
  BLUE occupied / RED cleaning / ORANGE cleaning-in-progress / GREY maintenance /
  YELLOW reserved. Statuses are always derived, never typed by hand.
- **Bookings & Check-in/Check-out** with overlap-proof category availability,
  advance payments, and automatic GST stay invoices (12% room / 5% food split).
- **Room Configuration** (Settings) — the Owner re-categorises any room between
  AC / Non-AC / Monthly PG at any time; changes propagate live to every screen.
  Monthly PG rooms count toward occupancy but never toward revenue, ADR, or
  tariff totals (owner-managed rent, always price-blank).
- **Restaurant QR ordering** — guest-facing menu at `/order/T1–T8` (tables) and
  `/order/R101…R309` (in-room), with live order tracking.
- **Kitchen Display System** with live prep timers; reception approval flow.
- **GST billing** + Tally Prime XML/CSV export; invoice format `INV-YYYY-NNNN`.
- **Housekeeping** queue + maintenance holds; checkout auto-flags the room RED.
- **Settings** — live menu manager, room tariffs, guest feedback inbox,
  owner-only security audit log.
- **5-role RBAC** enforced server-side on every API route (UI hiding is only
  cosmetic):

  | Role | Scope |
  |---|---|
  | Owner | Everything — room configuration, tariffs, menu pricing, Tally, audit |
  | Management | Operations: bookings, check-in/out, housekeeping, POS, billing |
  | Reception | Front desk: arrivals, walk-ins, QR order approval, POS |
  | Kitchen | KDS only — price-stripped tickets, preparing/ready status |
  | Housekeeping | Cleaning queue + maintenance reports only |

## Local development

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev                  # http://localhost:3001
```

Staff sign-in uses role + PIN (demo PINs are seeded server-side in
`lib/portal-auth.ts` — change them before any real production use).

## Environment variables

See `.env.example` — never commit real `.env` files.

| Variable | Required | Purpose |
|---|---|---|
| `PORTAL_SESSION_SECRET` | **production** | HMAC signing secret for staff sessions |
| `NEXT_PUBLIC_SUPABASE_URL` | for cloud DB | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | for cloud DB | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Supabase service role — never exposed to the browser |
| `NEXT_PUBLIC_WEBSITE_URL` | optional | Public website origin for cross-links |
| `PMS_DATA_FILE` | local only | Absolute path of the shared JSON data file |

## Deployment (Vercel)

1. Import this repository in Vercel → framework preset **Next.js** (auto-detected).
2. Root directory: repository root. Build `next build`, output `.next` (defaults).
3. Set the environment variables above (**`PORTAL_SESSION_SECRET` is required in
   production** — the app refuses to start without it).
4. HTTPS is automatic on the `*.vercel.app` domain (or attach a custom domain).

> Note: the JSON file engine is for local/demo use. On serverless hosting the
> filesystem is ephemeral — configure the Supabase variables for persistent
> cloud data before relying on a hosted deployment.
