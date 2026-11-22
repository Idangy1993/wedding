# Vows

Wedding guest list, invitations, and RSVPs. Working title; originally scoped as VowsCRM.

The couple’s product lives here. Guests RSVP on a tokenized public page.

## Status

**Phases 1–9 of this horizon are built.** Live reception is Later. The app is not deployed to Vercel yet (Neon Postgres is connected).

| Phase | Name | Status |
| --- | --- | --- |
| 1 | Foundation (schema, theme, seed, tests) | Done |
| 2 | Contact parser & ingest | Done |
| 3 | Workspace, import wizard | Done |
| 4 | Plan (shared Google Doc) | Done |
| 5 | People lists (Review / Invite / Maybe / Trash) | Done |
| 6 | Allocation (seats, bulk) | Done |
| 7 | Personalized guest RSVP page | Done |
| 8 | Name lists, saved imports, RSVP export | Done |
| 9 | WhatsApp dispatcher (Green API) | Done |
| Later | Analytics & live reception | Not started |

Full roadmap and Design Bible: [docs/PLAN.md](docs/PLAN.md). UI follows Can’t Sit (Geist UI, Fraunces wordmark, lipstick pulse, app shell). Guest RSVP is a ceremony surface and must not leak into admin.

Mobile is the primary UX. Desktop is the dense variant.

## What’s built

- Next.js 16 App Router, React 19, TypeScript, Tailwind 4, Prisma 6, Postgres (Neon in `.env`, local `vows_test` for Vitest).
- Couple workspace: desktop left nav; mobile compact top bar + bottom tabs (Plan / People / Import). No hamburger.
- Plan at `/plan`: couple’s shared Google Doc or Sheet. Desktop embeds it; mobile opens it in Google. Kanban code exists but is not the daily home.
- People at `/guests`: Review, Invite, Maybe, Trash, plus whose list (All / partner / Both). Mobile: swipe right to Invite, left to Maybe; Trash is a button. Desktop: chips, keyboard (`1` `2` `3` `Z`), drag onto tabs.
- Import at `/import`: name the list, pick whose it is, preview (new / already on list / skipped), confirm → Review. Saved lists can be renamed or removed (people stay). Second mode: `/import?mode=names` (paste a list; unique full names auto-match; same first names and Notes headings need a check; Invite).
- **Export** on People (current tab / whose list / search) and on each saved import. CSV: `name,phone,email,seats,side,rsvp_link,rsvp_status` — `rsvp_link` is `/rsvp/{token}`.
- Israeli phone normalization (`052-…` → `+972…`), fingerprint dedup, heuristic tags (Family, Work, Army, Vendor, DJ, Photographer).
- Public `/rsvp/[token]`: meals, calendar, maps.
- **WhatsApp send** on People → Invite (Green API). `DispatchLog` per attempt. Copy WhatsApp stays as fallback. Keep `GREEN_API_*` in local `.env`; set `APP_URL` to the public origin guests can open.
- Schema also covers later work: seating, check-in.
- Seed: Idan & Noam.

## What’s not built

- SMS send, delivery webhooks.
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
| `/plan` | Shared Google Doc or Sheet (daily home) |
| `/guests` | People — Review inbox |
| `/guests?side=invite` | Invite list |
| `/guests?side=maybe` | Maybe list |
| `/guests?side=trash` | Trash |
| `/guests?list=partner_a` | Filter by partner A’s list |
| `/guests?list=partner_b` | Filter by partner B’s list |
| `/import` | Contact file import (vCard / CSV) |
| `/import?mode=names` | Paste a name list and match contacts |
| `/guests/export` | Download the current People list as an RSVP CSV |
| `/admin/import` | Redirects to `/import` |
| `/rsvp/[token]` | Guest RSVP (ceremony surface) |
| `/internal/tokens` | Internal Studio preview (not product) |

## Stack

Next.js 16 · React 19 · TypeScript (strict) · Tailwind CSS 4 · Prisma · PostgreSQL (Neon) · Vitest · Radix / shadcn-style primitives · Lucide · Framer Motion · dnd-kit.
