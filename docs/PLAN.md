# Plan

Phased build. Horizon for this document: couple planning through guest RSVP. Dispatcher, seating studio, check-in, and analytics are Later.

Product: **You can’t sit with us** — couple-facing planning and people lists; guest-facing RSVP.

## Working rules

- TypeScript stays strict. No `any`.
- Prisma schema in `prisma/schema.prisma` is the source of truth. Prefer extending it over rewriting.
- Tests: Vitest. Parser/normalizer work is unit-tested; DB writes use `vows_test`.
- UI: Design Bible below. Couple app is Can’t Sit (Geist UI, Fraunces wordmark, lipstick pulse, app shell). No SplitFrame chrome.
- Auth is deferred. Server actions use the first wedding in the database.
- Deploy target: Vercel + Neon. `DATABASE_URL` must be the **unpooled** connection.

## Design Bible

Binding for every later phase. Couple workspace first. Guest RSVP is a separate ceremony surface — invitation language does not leak into Plan or People.

The couple workspace is the app shell at `/plan`, `/guests`, and `/import`. Do not bring back `SplitFrame`.

### 1. Product thesis

You can’t sit with us is a **studio for two people planning a wedding and sorting people**. Daily surface is the plan. People live in her list, his list, and the joined list. Not Zola, not Paperless Post, not a magazine cover. Sarcastic brand; quiet tool.

Job to be done: keep the shared plan in Google Docs → dump phone contacts → swipe or tap people onto Invite / Maybe / Trash → allocate seats → guests RSVP on a token page.

Mobile is the primary UX; desktop is the dense variant. One primary action per screen. Keyboard is a first-class input on desktop. Drag-and-drop is for reorder and assignment on desktop. Mobile People uses row swipe (right Invite, left Maybe). Gesture-only is banned — buttons, drawer/sheet, and keyboard always remain.

### 2. Two surfaces (do not mix)

- **Couple workspace** (Plan, People, Import): dense, quiet, full-width app shell. This bible.
- **Guest ceremony** (public `/rsvp/[token]` only): invitation-grade. May use display type and a single photo. Must not leak into admin chrome.

`SplitFrame` (black left / cream right) is **retired as app chrome**. Do not reuse it for plan, people, import, or analytics. A guest RSVP page may be cinematic; the couple tool may not.

### 3. Visual system — “Can't Sit”

Pretty wedding type saying something rude. Sketch mark is the kiss + the finger.

- **Canvas** `#F6F0E8` (warm yearbook paper)
- **Ink** `#121110`
- **Muted** `#6B6560`
- **Rule** `#E6DDD2`
- **Surface** `#FFFBF6`
- **Accent (one moment)** lipstick `#E11D5A` — CSS token remains `--oxide` / `text-oxide`. Invite, inbox count, focus, active tab hairline — not backgrounds.
- **Success** `#2F5A45` · **Danger** `#9B2C2C`
- **No gold token.** Primary buttons are ink. Lipstick is the pulse, not the chrome.
- **Radius** 8px. **Spacing** 8px grid. Row height ~48px. Touch targets 44px.
- **Type:** Geist Sans for UI. Fraunces italic for the wordmark only. Hebrew later: IBM Plex Sans + IBM Plex Sans Hebrew; until then ship English and use logical CSS (`ps`/`pe`, `ms`/`me`) so RTL does not require a rewrite.
- **Motion:** 150–250ms ease-out; `transform`/`opacity` only; honor `prefers-reduced-motion`. Framer Motion is allowed for row/card motion, not as page-load theater.

Wordmark: sketch mark + stacked “You can’t / sit with us.” in the desktop aside. Mobile header is the 32px mark only (full name is visually hidden). Couple names are data in a header meta line, not a hero. Guest RSVP stays ceremony — no mark, no snark.

### 4. App shell (all couple routes)

```
Mobile:  [ mark · couple ]     page title + filters + content
         Plan    People (12)    Import     ← bottom tabs (lipstick hairline on current)

Desktop: [ mark + You can’t    Plan    People (12)    Import
           sit with us. ]      page title + primary action
                               filters / search
                               content (board, list, wizard)
```

- Desktop: 220px left nav + main. No 50/50 columns.
- Mobile: compact top bar (32px mark + couple, safe-area) and a **bottom tab bar** for the three destinations. **No hamburger.** Unassigned is a state of People, not a fourth nav item. Unassigned count uses the lipstick tabular badge.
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

### 6. Signature UX — Plan

Route `/plan`. Daily home is the couple’s shared **Google Doc or Sheet**.

- Desktop: in-page embed. Mobile: primary **Open in Google Docs/Sheets** (no iframe). Change / Remove stay on the page.
- Paste a view-or-edit share link. Published “Publish to web” links work too.
- Kanban (`plan-board.tsx`) is not mounted. Do not revive it unless asked.

### 7. Signature UX — People lists

Route `/guests`. Pipeline tabs **Review | Invite | Maybe | Trash**. Whose-list filter **All | {partnerA} | {partnerB} | Both**.

- **Review** = `INBOX` (default). Whoever stays here is not invited.
- **Invite** = `INVITE`. **Maybe** = `MAYBE`. **Trash** = `EXCLUDE`.
- Whose list: `{partnerA}` = `PARTNER_A` (or list tag). `{partnerB}` = `PARTNER_B`. **Both** = `SHARED`. Import tags the file to a list before Review.
- Desktop: dense list, Invite/Maybe/Trash chips, drag onto pipeline tabs, keyboard.
- Mobile: swipe right = Invite, swipe left = Maybe. Trash is a 44px button. Undo after a swipe. Invite/Maybe chips hide unless `prefers-reduced-motion`.
- Keyboard: `1` Invite · `2` Maybe · `3` Trash · `Z` Undo (desktop; hint hidden on mobile).
- Click a person → sheet: name, phone, pipeline. Send to Invite / Maybe / Trash.

Do **not** build a swipe-only card deck as the desktop product.

### 8. Import

Contacts: Choose (drop extra on desktop) → name the list → whose list → Preview → Confirm → Review. Preview is mandatory. Duplicates visible before commit.

Name list (`/import?mode=names`): paste / .txt / .csv → match contacts → Invite onto a side.

- Auto-match only a **unique full name**. Same first name, family-only rows, and leftover given names need a tap. Prefixes do not steal longer names (`Dan` ≠ Dana).
- Notes headings are skipped (Family, Friends, Mom’s side:, צד כלה, sentence-length notes). Named groups like Cohen family stay as people.
- Mobile review is one name at a time. Tabs: **Needs attention | Matched | All**. Desktop keeps the dense table; `Y` confirms a unique suggestion.
- Saved imports show on Import (nickname, source, counts). Rename. Delete warns first; today it removes the batch, not the people.

### 8b. Export (RSVP CSV)

Export the list you are looking at. People **Export** uses the current tab, whose-list filter, and search. Each saved import has its own Export.

CSV columns match the RSVP / dispatcher placeholders: `name`, `phone`, `email`, `seats`, `side`, `rsvp_link`, `rsvp_status`. `rsvp_link` is `/rsvp/{token}`. UTF-8 BOM for Excel. Route: `/guests/export`.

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
- Seed: Idan & Noam, tags, meals, contacts, guests, sample RSVP.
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
- Import: Choose → Preview → Confirm → Review. Name list mode at `/import?mode=names`.
- Saved imports on `/import`: nickname, rename, delete (warns; people stay).

## Phase 4 — Plan (done)

`/plan` is the daily home. `/` → `/plan`.

**Shipped**

- `Wedding.planDocUrl`. Embed a shared Google Doc or Sheet on desktop; Open in Google on mobile.
- `PlanningTask` fields and kanban (`plan-board.tsx`) exist in the repo but are not mounted.

## Phase 5 — People lists (done)

Review / Invite / Maybe / Trash. Import tags whose list. Mobile row swipe. No duplicate `rsvpToken`.

**Quality gate:** swipe/tap persist; Review empties when placed; tests for promote + pipeline change.

## Phase 6 — Allocation (done)

List you can run: `allocatedSeats`, plus-ones, bulk side/seats.

**Quality gate:** bulk update tests; unique tokens.

## Phase 7 — Guest RSVP (done)

Public `/rsvp/[token]`. Ceremony surface — invitation-grade, not the couple shell.

- Welcome by name; accept / decline / maybe.
- Meal choices limited by `allocatedSeats`.
- Add to calendar (Google / Apple / Outlook); Waze / Apple / Google Maps from venue lat/lng.
- Write `RsvpResponse` / `MealSelection`; set `rsvpStatus`.

**Quality gate:** token-only access (no listing other guests); meal counts cannot exceed allocation.

## Phase 8 — Name lists, saved imports, RSVP export (done)

Paste a name list, match safely, keep imported lists, export RSVP CSVs.

**Shipped**

- Parser + matcher (`src/lib/names/`): unique full-name auto-match; ambiguous same-name pick; skip Notes headings.
- Wizard: mobile one-at-a-time card; Needs attention / Matched / All; Find / Add / Skip.
- `ContactImport.nickname`. Catalog on Import. Name-list confirm creates a MANUAL import.
- RSVP CSV export (`/guests/export`) from People (current filters) and each saved list. Columns: name, phone, email, seats, side, rsvp_link, rsvp_status.

**Quality gate:** parse/match unit tests; export CSV tests; browser paste → match → invite; download Invite CSV.

## Phase 9 — WhatsApp dispatcher (done)

Couple sends from People → Invite via Green API. Public `/rsvp/[token]` is unchanged.

**Shipped**

- Green API adapter (`src/lib/dispatch/`): chat id, `getStateInstance`, `sendMessage`.
- People → Invite **Send WhatsApp** confirm sheet (ready / missing phone / awaiting). Drawer send / send again. Editable phone (fingerprint restamped).
- `DispatchLog` for each attempt. `NOT_SENT` → `PENDING` only when Green API queues the message.
- Copy WhatsApp remains the fallback. Keys stay optional at boot; required at send.

**Quality gate:** fake-provider tests (phone fallback, unauthorized instance, no status flip on fail, bulk cap 25); one contact-phone guest and one name-list guest (after adding a phone) can be sent; token page still writes Yes/No.

## Later (not this horizon)

- SMS send. Delivery webhooks (`DELIVERED`).
- **Analytics & live reception:** confirmed / declined / pending / dietary totals; catering export; seating matrix; check-in (`ArrivalStatus`, `CheckInEvent`).
- Kanban planning board (code exists; not the daily home).

## Open (not a phase)

- Vercel project + env `DATABASE_URL` (unpooled) + `prisma migrate deploy` on build.
- Auth (Clerk / Auth.js / other). Neon has no `auth.uid()`; current RLS file is Supabase-shaped and unused.
- Hebrew/RTL UI (`Wedding.locale` exists). Layout must stay RTL-ready via logical CSS; copy can wait.
- Real event date/venue (seed couple is Idan & Noam).

## How we move

1. Implement one phase.
2. Run `npm run test:run`, `npm run lint`, `npm run typecheck`.
3. Verify the UI in the browser against the Design Bible.
4. Stop for approval before the next phase.
