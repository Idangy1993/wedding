# Vows

Wedding guest list, invitations, and RSVPs. Working title; originally scoped as VowsCRM.

The couple’s product lives here. Guests RSVP on a tokenized public page.

## Status

**Phases 1–7 of this horizon are built.** Dispatcher and live reception are Later. The app is not deployed to Vercel yet (Neon Postgres is connected).

| Phase | Name | Status |
| --- | --- | --- |
| 1 | Foundation (schema, theme, seed, tests) | Done |
| 2 | Contact parser & ingest | Done |
| 3 | Workspace, import wizard | Done |
| 4 | Planning board | Done |
| 5 | Bride / Groom / Together lists | Done |
| 6 | Allocation (seats, bulk) | Done |
| 7 | Personalized guest RSVP page | Done |
| Later | Dispatcher (SMS / WhatsApp) | Not started |
| Later | Analytics & live reception | Not started |

Full roadmap and Design Bible: [docs/PLAN.md](docs/PLAN.md). UI follows Tel Aviv Studio (Geist, oxide, app shell). Guest RSVP is a ceremony surface and must not leak into admin.

## What’s built

- Next.js 16 App Router, React 19, TypeScript, Tailwind 4, Prisma 6, Postgres (Neon in `.env`, local `vows_test` for Vitest).
- Couple workspace: left nav (Plan / People / Import).
- Planning board at `/plan`: drag columns, owner filter, task drawer.
- People at `/guests`: Unassigned, partner lists, Together; drag or tap to assign a side.
- Import wizard at `/import`: preview (new / already on list / skipped) then confirm → Unassigned.
- Israeli phone normalization (`052-…` → `+972…`), fingerprint dedup, heuristic tags (Family, Work, Army, Vendor, DJ, Photographer).
- Public `/rsvp/[token]`: meals, calendar, maps.
- Schema also covers later work: seating, dispatch, check-in.
- Seed: Maya & Noam, ~24 contacts, 12 curated guests, planning tasks.

## What’s not built

- SMS/WhatsApp send and logs.
- RSVP analytics, catering export, door check-in, seating studio.
- Auth (no login; first wedding in the DB is used).
- Vercel production deploy.

## Run locally

```bash
cp .env.example .env   # then set DATABASE_URL (Neon unpooled) and DATABASE_URL_TEST
npm run db:up          # Docker Postgres, or Homebrew postgresql@16 if Docker is missing
npx prisma migrate dev
npm run db:seed
npm run dev            # http://localhost:3000
```

**Database**

- App: `DATABASE_URL` — Neon **unpooled** (`DATABASE_URL_UNPOOLED` / `POSTGRES_URL_NON_POOLING`). PgBouncer cannot run Prisma migrations.
- Tests: `DATABASE_URL_TEST` — local `vows_test` (`postgresql://vows:vows@localhost:5432/vows_test`).
- Browse: `npm run db:studio`

**Checks**

```bash
npm run test:run
npm run lint
npm run typecheck
```

## Routes

| Path | Purpose |
| --- | --- |
| `/` | Redirects to `/plan` |
| `/plan` | Planning board (daily home) |
| `/guests` | Together list |
| `/guests?side=unassigned` | Unassigned inbox |
| `/guests?side=partner_a` | Partner A list |
| `/guests?side=partner_b` | Partner B list |
| `/import` | Import wizard |
| `/admin/import` | Redirects to `/import` |
| `/rsvp/[token]` | Guest RSVP (ceremony surface) |
| `/internal/tokens` | Internal Studio preview (not product) |

## Stack

Next.js 16 · React 19 · TypeScript (strict) · Tailwind CSS 4 · Prisma · PostgreSQL (Neon) · Vitest · Radix / shadcn-style primitives · Lucide · Framer Motion · dnd-kit.
