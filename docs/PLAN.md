# Plan

Phased build. Horizon for this document: couple planning through guest RSVP. Dispatcher, seating studio, check-in, and analytics are Later.

Product: **Vows** — couple-facing planning and people lists; guest-facing RSVP.

## Working rules

- TypeScript stays strict. No `any`.
- Prisma schema in `prisma/schema.prisma` is the source of truth. Prefer extending it over rewriting.
- Tests: Vitest. Parser/normalizer work is unit-tested; DB writes use `vows_test`.
- UI: Design Bible below. Couple app is Tel Aviv Studio (Geist, oxide accent, app shell). No SplitFrame chrome.
- Auth is deferred. Server actions use the first wedding in the database.
- Deploy target: Vercel + Neon. `DATABASE_URL` must be the **unpooled** connection.

## Design Bible

Binding for every later phase. Couple workspace first. Guest RSVP is a separate ceremony surface — invitation language does not leak into Plan or People.

The couple workspace is the app shell at `/plan`, `/guests`, and `/import`. Do not bring back `SplitFrame`.

### 1. Product thesis

Vows is a **studio for two people planning a wedding and sorting people**. Daily surface is the plan. People live in her list, his list, and the joined list. Not Zola, not Paperless Post, not a magazine cover.

Job to be done: plan the wedding on a board you can click and drag → dump phone contacts → place people on Maya / Noam / Together → allocate seats → guests RSVP on a token page.

Mobile is the primary UX; desktop is the dense variant. One primary action per screen. Keyboard is a first-class input on desktop. Drag-and-drop is for reorder and assignment on desktop. Mobile People uses row swipe (right Invite, left Maybe). Gesture-only is banned — buttons, drawer/sheet, and keyboard always remain.

### 2. Two surfaces (do not mix)

- **Couple workspace** (Plan, People, Import): dense, quiet, full-width app shell. This bible.
- **Guest ceremony** (public `/rsvp/[token]` only): invitation-grade. May use display type and a single photo. Must not leak into admin chrome.

`SplitFrame` (black left / cream right) is **retired as app chrome**. Do not reuse it for plan, people, import, or analytics. A guest RSVP page may be cinematic; the couple tool may not.

### 3. Visual system — “Tel Aviv Studio”

Full reset from Instrument + gold + split.

- **Canvas** `#F4F3EF` (cool stone, not yellow ivory)
- **Ink** `#161615`
- **Muted** `#6A6863`
- **Rule** `#E2E0DA`
- **Surface** `#FFFEFC`
- **Accent (one moment)** oxide `#C24E1D` — plaster / terracotta. Invite, inbox count, and focus — not backgrounds.
- **Success** `#2F5A45` · **Danger** `#9B2C2C`
- **No gold token.** Primary buttons are ink. Oxide is the pulse, not the chrome.
- **Radius** 8px. **Spacing** 8px grid. Row height ~48px. Touch targets 44px.
- **Type:** Geist Sans for UI and wordmark (tight tracking, regular weight, not italic serif). No display serif in the couple app. Hebrew later: IBM Plex Sans + IBM Plex Sans Hebrew; until then ship English and use logical CSS (`ps`/`pe`, `ms`/`me`) so RTL does not require a rewrite.
- **Motion:** 150–250ms ease-out; `transform`/`opacity` only; honor `prefers-reduced-motion`. Framer Motion is allowed for row/card motion, not as page-load theater.

Wordmark: small “Vows” in the shell. Couple names are data in a header meta line, not a hero.

### 4. App shell (all couple routes)

```
Mobile:  [ Vows · couple ]     page title + filters + content
         Plan    People (12)    Import     ← bottom tabs

Desktop: [ Vows ]          Plan    People (12)    Import
                           page title + primary action
                           filters / search
                           content (board, list, wizard)
```

- Desktop: 220px left nav + main. No 50/50 columns.
- Mobile: compact top bar (wordmark + couple, safe-area) and a **bottom tab bar** for the three destinations. **No hamburger.** Unassigned is a state of People, not a fourth nav item. Unassigned count uses the oxide tabular badge.
- `/` redirects to `/plan`. `/admin/import` redirects to `/import`.
- Viewport: `viewport-fit=cover` so `env(safe-area-inset-*)` works. Never `user-scalable=no`.

### 5. Components and interaction rules

Follow these for every new screen.

- **Buttons:** verb-first (“Add Task”, “Move to Maya”, “Save changes”). One primary per region. Equal-weight button rows are banned.
- **Lists / tables:** name → phone → tags → status. Hover + selected state. `min-w-0` + truncate. Numbers `tabular-nums`. Virtualize past ~50 rows.
- **Search:** visible field on the people list; `⌘K` may focus it. Debounce 200–300ms. Query in the URL (`?q=`, `?side=`).
- **Filters:** segmented control with an obvious active state. Sync to URL. Mobile: horizontal scroll + snap, not wrapping chip soup.
- **File upload:** mobile primary is **Choose a file**; drop is extra on desktop. Show name, size, type; reject non-`.vcf`/`.csv` with an inline error (not silence). After select: **preview** (new / duplicate / skip) then confirm. Then land in Unassigned, not a dead success line. Preview is stacked rows on mobile, a table on desktop.
- **Empty states:** headline + one sentence + primary CTA in-place (not a blank column).
- **Loading:** skeleton matching the list or board shape after 300ms; no full-page spinner.
- **Toasts:** 4–6s, dismissible, `aria-live="polite"`. Destructive ops include Undo.
- **Drawers / sheets:** desktop detail on the right (320–480px). Mobile: bottom sheet (~90dvh, rounded top, safe-area). Escape, overlay click, and X close. Focus trap. `overscroll-behavior: contain`.
- **Forms:** labels above inputs; `htmlFor`; autocomplete/name; inline errors on blur; submit stays enabled until the request starts.
- **Focus:** `focus-visible` ring in ink/oxide. Never `outline-none` without a replacement.
- **Badges:** 1–2 words; semantic colors only (status), not rainbow tags. Tags that are categories stay outline/muted.
- **Copy:** second person, active voice, Title Case on buttons/headings, ellipsis `…`, curly quotes. Errors include the next step (“Choose a .vcf or .csv.”).
- **Disabled:** if a control is disabled, say why next to it.
- **Drag and drop:** desktop has visible drop targets. Keyboard reorder/assign required. Do not ship gesture-only.
- **People swipe (mobile):** Gmail-style row swipe. Right = Invite, left = Maybe. Trash is a button. Axis-lock so vertical scroll wins. `prefers-reduced-motion` keeps Invite/Maybe chips and skips translation.

Banned: giant invitation serif in the couple app, italic ampersand as layout, gold, purple gradients, Inter-on-white SaaS, auto-advancing carousels, placeholder-as-label, icon-only buttons without `aria-label`, Tinder-only triage as the desktop IA, swipe-only card deck as the desktop product.

### 6. Signature UX — Planning board

Route `/plan`. Kanban **To do / Doing / Done**. Owner filter **All | {partnerA} | {partnerB} | Both** (names from the wedding, not generic Bride/Groom).

- Drag cards between columns (status) and reorder inside a column. Keyboard: arrows, Enter opens, Delete with confirm.
- Click a card → sheet (bottom on mobile, right drawer on desktop): title, due date, notes, owner, category chips. One primary: **Save changes**.
- Add: one field + Enter → To do + Both.
- Column counts `tabular-nums`. Oxide for counts and focus, not column fills.
- Empty board: headline + one sentence + CTA.

### 7. Signature UX — People lists

Route `/guests`. Segmented **Unassigned | {partnerA} | {partnerB} | Together**.

- **{partnerA}** = `Guest.side PARTNER_A`. **{partnerB}** = `PARTNER_B`.
- **Together** = joined invited list (`PARTNER_A` + `PARTNER_B` + `SHARED`). `SHARED` shows a **Both** badge (outline/muted).
- **Unassigned** = contacts still in inbox. Drag or tap onto a side → promote to `Guest` with that `side` and `INVITE`. Together as a drop target assigns `SHARED`. **Not inviting** → `EXCLUDE` (contact only).
- Desktop: dense list, Invite/Maybe/Trash chips, visible drop targets, keyboard. Unchanged.
- Mobile: swipe right = Invite, swipe left = Maybe. Trash is a 44px button. Undo toast after a swipe. Invite/Maybe chips hide unless `prefers-reduced-motion`.
- Keyboard on Unassigned: `1` Invite · `2` Maybe · `3` Trash · `Z` Undo (desktop; hint hidden on mobile).
- Click a person → sheet: name, phone, side, seats, plus-ones. Invite **requires a side**.
- Together list: sticky header, search, bulk bar for side and seats. HUD is allocated headcount, not a fake budget.

Do **not** build a swipe-only card deck as the desktop product.

### 8. Import

Wizard: Choose (drop extra on desktop) → Preview → Confirm → Unassigned. Preview is mandatory. Duplicates visible before commit.

### 9. Accessibility floor (every phase)

Skip link; one `h1`; semantic `main`/`nav`; contrast AA; 44px targets; `prefers-reduced-motion`; no `user-scalable=no`. Plan, import, and people must be fully keyboard-operable.

### 10. Living preview

`/internal/tokens` remains internal. When tokens are next implemented, rebuild it to show: type scale, color, buttons, badges (status only), list row, empty state, focus ring — not a random card form.

## Phase 1 — Foundation (done)

Project setup, design system, full DB schema, seed, model tests.

**Shipped**

- Next.js App Router, Tailwind 4, Prisma 6, Zod env.
- Complete schema: Wedding, ContactImport, Contact, Guest, Household, Tag, meals, RSVP, Table, seating, MessageTemplate, DispatchLog, CheckInEvent, PlanningTask.
- RLS SQL for a future hosted Auth story: `prisma/sql/rls.sql` (not applied on Neon).
- Seed: Maya & Noam, tags, meals, contacts, guests, sample RSVP.
- Vitest against local Postgres `vows_test`.

## Phase 2 — Contact parser & ingest (done)

vCard + CSV ingestion, phone normalization, dedup, tags.

**Shipped**

- Parsers: `src/lib/contacts/` (vCard, Google CSV, Outlook CSV).
- `05x` / `972` / `+972` → E.164; international numbers kept.
- Fingerprint dedup (name + phone or email) within a file and against existing rows.
- Heuristic tags: Family, Work, Army, Photographer, DJ, Vendor (EN + Hebrew needles).
- Persist via `saveContactImport` + server action; UI at `/import`.
- Tests: phone, fingerprint, heuristics, vcf, csv, ingest, DB reimport.

**UI follow-up (superseded)**

- A split invitation layout shipped after Phase 2 and was retired by the Studio reset (Phase 3).

## Phase 3 — Workspace & import (done)

Couple workspace: app shell, guest list, import wizard with preview, list-native inbox.

- Routes: `/guests`, `/import`. `/admin/import` → `/import`.
- Desktop: dense list, selected row, contact drawer.
- Import: Drop → Preview → Confirm → Unassigned.

## Phase 4 — Planning board (this horizon)

`/plan` is the daily home. `/` → `/plan`.

- Extend `PlanningTask`: `owner`, `sortOrder`, `notes`, `category`.
- Kanban + owner filter + drawer. Seed enough tasks that the board is viable.

**Quality gate:** drag column and owner persist after refresh; click-edit saves; keyboard path; tests on `vows_test`.

## Phase 5 — Bride / Groom / Together

People lists with Unassigned inbox. Invite requires a side. Drag + tap. No duplicate `rsvpToken`.

**Quality gate:** drag/tap persist; Together count = A + B + Shared; Unassigned empties when placed; tests for promote + side change.

## Phase 6 — Allocation

Together list you can run: `allocatedSeats`, plus-ones, bulk side/seats. HUD from seats.

**Quality gate:** bulk update tests; unique tokens.

## Phase 7 — Guest RSVP (end of this horizon)

Public `/rsvp/[token]`. Ceremony surface — invitation-grade, not the couple shell.

- Welcome by name; accept / decline / maybe.
- Meal choices limited by `allocatedSeats`.
- Add to calendar (Google / Apple / Outlook); Waze / Apple / Google Maps from venue lat/lng.
- Write `RsvpResponse` / `MealSelection`; set `rsvpStatus`.

**Quality gate:** token-only access (no listing other guests); meal counts cannot exceed allocation.

## Later (not this horizon)

- **Dispatcher:** templates with `{{name}}` and `{{rsvp_link}}`; SMS / WhatsApp; dispatch log. Server-only.
- **Analytics & live reception:** confirmed / declined / pending / dietary totals; catering export; seating matrix; check-in (`ArrivalStatus`, `CheckInEvent`).
- Couple workspace chrome (this bible). No SplitFrame.

## Open (not a phase)

- Vercel project + env `DATABASE_URL` (unpooled) + `prisma migrate deploy` on build.
- Auth (Clerk / Auth.js / other). Neon has no `auth.uid()`; current RLS file is Supabase-shaped and unused.
- Hebrew/RTL UI (`Wedding.locale` exists). Layout must stay RTL-ready via logical CSS; copy can wait.
- Real couple names/date (seed is Maya & Noam).

## How we move

1. Implement one phase.
2. Run `npm run test:run`, `npm run lint`, `npm run typecheck`.
3. Verify the UI in the browser against the Design Bible.
4. Stop for approval before the next phase.
