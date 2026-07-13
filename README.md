# AB Agent

**Every purchase order gets a confirmed, correct delivery date — without a human reading documents.**

A purchasing clerk ("Günther") uploads the morning SAP PO export; supplier order
confirmations (ABs — *Auftragsbestätigungen*) arrive by upload or forwarded email;
AB Agent reads them with an LLM, matches each position against the PO, and routes the
result into one of three buckets. Only judgement calls and nudges surface;
everything else flows through silently and lands in one evening CSV for SAP
mass-import.

- ✅ **Match** → auto-filed, appears only in the daily digest, queued for export. Zero clicks.
- ⚠️ **Deviation** → a card stating each finding in human terms, with Accept / Copy pushback / Escalate.
- ⏳ **No AB yet** → silent for 3 business days → ❌ **Overdue** with a pre-written chaser (level 1, then level 2 with a deadline).

## Stack

- **Next.js 16** (App Router, route handlers) · **Tailwind v4 + shadcn** (rebranded to the AB Agent design system)
- **Anthropic `claude-opus-4-8`** for extraction — server-side only, forced tool-use (`extract_ab`)
- **Supabase** — Postgres (business tables) + Storage (original AB PDFs)
- **Tests** — Node's built-in runner (`node --test`) via `tsx`, no extra framework

## Repository layout

```
src/lib/
  config.ts            central env access (fails loudly on a missing var)
  dates.ts             German/ISO dates, "KW 31" → Friday, business-day clock
  hash.ts              content-hash dedupe (bytes for PDFs, normalized text for emails)
  extraction/
    schema.ts          the forced-tool JSON schema + German system prompt
    extract.ts         one model call → normalized Extraction (KW/price/date hardening)
  matching.ts          deterministic per-position matching → findings (pure)
  pipeline.ts          ingest: dedupe → store original → extract → match → persist → auto-resolve chasers
  sap/
    mapping.ts         logical field ↔ CSV column mapping + forgiving header synonyms
    import.ts          parse ugly SAP CSVs (junk rows, German numbers, Latin-1)
    export.ts          evening SAP mass-import CSV (semicolon, German numbers, BOM)
  store.ts             all Supabase reads/writes; imports update FACTS, never DECISIONS
  readmodel.ts         derived views: digest, awaiting/overdue (configurable deadlines)
  views.ts             inbox rows, PO line items, and the shared drawer + timeline
  findings.ts          English UI labels for findings (emails stay German)
  chaser.ts            German chaser (level 1/2) + pushback email drafts
  samples.ts           GENERATED demo documents (PDFs + SAP CSV) for the live seed
  seed.ts              seedDemo(): runs the REAL pipeline over samples.ts

src/app/api/            route handlers (see the daily-loop table below)
supabase/migrations/    0001_init.sql + 0002_settings_export.sql
fixtures/               real test material + expected/ ground truth (see Tests)
tests/                  automated suite that runs the real pipeline against fixtures/
scripts/                seed.ts (drives /api/seed)
```

## Setup

1. **Install** (already done if you cloned with `node_modules`):
   ```bash
   npm install
   ```
2. **Environment** — copy and fill in:
   ```bash
   cp .env.local.example .env.local
   ```
   Required: `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY` (service-role key is server-only — it bypasses
   RLS and is never sent to the browser). The Vercel↔Supabase integration also
   provisions `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `DATABASE_URL`. Optional:
   `SUPABASE_STORAGE_BUCKET`, `INBOUND_WEBHOOK_SECRET`, `MAIL_POLL_SECRET`
   (guards the mailbox poll/push routes), `SEED_TOKEN`, `SEED_BASE_URL`. The
   extraction model (`ANTHROPIC_MODEL`) and the cheap mailbox-triage classifier
   (`CLASSIFIER_MODEL`, Haiku) are code-level constants in `src/lib/config.ts`,
   not env vars.
3. **Database** — apply both migrations in the Supabase SQL editor (or `supabase db push`):
   ```
   supabase/migrations/0001_init.sql          # core schema
   supabase/migrations/0002_settings_export.sql  # deadlines + export history
   ```
   The `ab-documents` storage bucket is created automatically on first use.
4. **Run & seed**:
   ```bash
   npm run dev
   npm run seed        # POSTs /api/seed?reset=1 — imports the sample PO list
                       # and runs REAL extraction on the sample ABs
   ```
   The seed uses the exact production pipeline (`src/lib/seed.ts`), not canned
   results. It pre-loads the cold-visit demo state: one matched AB (digest), one
   deviation with three findings, one overdue PO with a drafted chaser.

Open <http://localhost:3000>. The UI is English: **Inbox** (home) · **Purchase
Orders** · **Import / Export** · **Settings**. New here? Use the "Try a sample"
links in the Inbox drop-zone strip.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js dev / production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` (must stay clean) |
| `npm test` | Runs the real pipeline against `fixtures/` (see Tests) |
| `npm run seed` | Seeds the live demo state via `/api/seed` |

## How the daily loop maps to the app

The UI chrome is English; generated supplier emails (chaser / pushback) stay German.

| Step | Where |
|---|---|
| Morning: import SAP export | **Import / Export → Import SAP list** (`POST /api/import`) |
| AB in (email) | `POST /api/inbound` — Resend/Postmark webhook; accepts `from`/`From`, `subject`/`Subject`, `text`/`TextBody`/`html`, and base64 attachments (`content`/`Content`). PDF attachments are extracted; otherwise the body text is. Guard with `?secret=` (or `x-webhook-secret`) if `INBOUND_WEBHOOK_SECRET` is set. |
| AB in (manual) | **Inbox** drop-zone strip (`POST /api/upload`, 10 MB limit, rate-limited) |
| Extract → match → route | `src/lib/pipeline.ts` → `extraction/` → `matching.ts` |
| Triage deviations / overdue | **Inbox** table (tabs All / Deviations / Overdue / Done) → row opens the **Drawer** (`GET /api/drawer`); decisions per line item via `POST /api/decisions`, chaser state via `/api/chasers` |
| Inspect a PO | **Purchase Orders** (one row per line item) → same Drawer from the PO side |
| Evening: results out | **Import / Export → Export confirmations** (`GET /api/export`, SAP mass-import CSV) |
| Deadlines / intake address | **Settings** (`/api/settings/deadlines`) |
| Column mapping | **Import / Export → Column mapping** (`/api/settings/mapping`) |

## State rules (imports update facts, never decisions)

Encoded in `src/lib/store.ts` and the schema:

- Accepting a deviation is stored in `decisions` keyed to `(po_number, position)` — a re-import does **not** resurface it.
- Snoozes and chaser levels live in `chasers`, keyed to the PO — they survive imports.
- A PO line absent from today's import is **archived** (status change), never deleted.
- The overdue clock starts from the PO **date**, not the import date.
- If SAP's export shows a confirmed date the tool didn't write, **SAP wins** and it's logged as `externally_changed`.
- Nothing in the business tables is ever deleted — every AB, extraction, decision and chaser is retained. (The `reset=1` seed wipe is an explicit maintenance op, guarded by `SEED_TOKEN`.)

## Test & demo data — two distinct sources

| | `src/lib/samples.ts` | `fixtures/` |
|---|---|---|
| **Used by** | the live app seed (`npm run seed`) | the automated suite (`npm test`) |
| **Form** | PDFs + SAP CSV generated at runtime with `pdf-lib` | committed real files + `expected/*.json` ground truth |
| **Scope** | 5 PO lines, 3 ABs + 1 non-AB flyer, dynamic overdue date | 34-line day-1 export, day-2 delta, an ugly real-SAP export, 3 AB PDFs, an email body, a Postmark webhook, a garbage PDF |
| **Extraction** | real pipeline at seed time | real pipeline at test time (model tests gated on a key) |

Neither hardcodes extraction output — both run documents through the genuine
`ingestDocument` path. `fixtures/README.md` documents every file and its expected
outcome.

## Automated tests

```bash
npm test          # 34 tests: 28 run offline, 6 gated on ANTHROPIC_API_KEY
npm run typecheck
```

The suite in `tests/` drives the **real** import / matching / store / dedupe /
export / read-model code against `fixtures/`. An in-memory Supabase stand-in
(`tests/helpers/fake-supabase.ts`, injected via the `__setTestSupabaseClient`
seam) replaces the live DB, so **no Docker or network** is needed while every
line of business logic remains the production path. The runner uses the
`react-server` condition so `server-only` modules import cleanly (wired into the
`test` script).

**Runs offline (28 tests):**

- **SAP parsing** (`sap-import.test.ts`) — the day-1/day-2 English exports (dot
  decimals) and the ugly real-format German export (junk header rows, decimal
  commas, thousands dots, Latin-1). *This surfaced and fixed a real bug: none of
  the fixture CSVs resolved against the original `HEADER_SYNONYMS`; the parser
  now recognizes both the English and the real-SAP German headers.*
- **State survival** (`import-state.test.ts`) — accept a deviation, re-import
  day-2: the decision is neither deleted nor duplicated, stays queued for export,
  and an overnight SAP-confirmed PO drops off the active queue. Plus the
  `externally_changed` path and chaser persistence across imports.
- **Matching rules** (`matching.test.ts`) — clean match, `date_later`, the price
  tolerance boundary (0.5%), `qty_mismatch`, `unconfirmed_date`, `no_po`, the
  Hartmann shape yielding exactly `{date_later, partial_split, price_increase}`,
  and the chaser/pushback drafts.
- **Read model** (`readmodel.test.ts`) — `getAwaiting` overdue vs. pending
  buckets (with "today" pinned to the fixtures' 2026-07-13), escalation level,
  sorting, and exclusion of confirmed POs.
- **Export** (`export.test.ts`) — auto-matched rows, the human-approved override,
  and German CSV formatting.
- **Edge cases** (`edgecases.test.ts`) — adversarial inputs: SAP trailing-minus
  negatives (`45,80-` → −45.80), impossible calendar dates (Feb 31, month 13,
  non-leap Feb 29) → null, out-of-range `KW` weeks, duplicate `(po, position)`
  rows, a missing required column's diagnostic, currency-mismatch deviations, and
  the position-resolver not force-binding an unmatched AB line to a stray PO line.

**Gated on `ANTHROPIC_API_KEY` (6 tests, `pipeline.model.test.ts`):** these run
the **real** Claude extraction (`ingestDocument`) over the actual PDFs/email and
assert against `fixtures/expected/*.json` — Hartmann's three findings incl. the
prose price change, FedernVogel's prose PO number, the MetallTech clean match,
the KW-32 email body, the Postmark webhook + re-POST dedupe, and the garbage-PDF
rejection. With no key set they **skip with a clear message** — nothing is
hardcoded. Set the key and re-run `npm test` to verify extraction end-to-end.

## Acceptance criteria → where covered

| # | Criterion | Coverage |
|---|---|---|
| 1 | MetallTech (4500112873) — clean layout → ✅ match | `pipeline.model` (real) · `matching` (deterministic) |
| 2 | Hartmann (4500112901) — **3** findings incl. price change **hidden in prose** | `pipeline.model` (real) · `matching` "Hartmann shape" |
| 3 | Federn Vogel (4500112944) — typewriter, PO # buried in prose → ✅ | `pipeline.model` (real) |
| 4 | Email body, no attachment, "KW 32" → matches 4500112956 | `pipeline.model` (real) |
| 5 | **State survival** — re-import must not resurrect decided items | `import-state` (offline) ✅ headline |
| 6 | Dedupe — same document twice → one record | `pipeline.model` (webhook re-POST) |
| 7 | Garbage in — non-AB → friendly "not an AB", no crash | `pipeline.model` (real) |
| 8 | Export — auto + approved rows, one per position | `export` (offline) |
| 9 | Ugly real-format SAP CSV parses correctly | `sap-import` (offline) |
| 10 | Overdue vs. pending queue from PO age | `readmodel` (offline) |

## Deploy (Vercel)

Set the same env vars in the Vercel project, apply the SQL migration to your
Supabase project, deploy, then seed against the deployed URL:

```bash
SEED_BASE_URL=https://your-app.vercel.app npm run seed
```

Point your inbound-email provider (Resend/Postmark) at
`https://your-app.vercel.app/api/inbound` (append `?secret=…` if you set
`INBOUND_WEBHOOK_SECRET`).

## Authentication & multi-tenancy

Every user signs in (Supabase Auth, email + password); the middleware
(`src/middleware.ts`) redirects anonymous traffic to `/login`. Signing up creates
a **company** and makes you its **owner**; owners invite teammates from
**Settings → Team**. All business data carries a `company_id` and every query is
scoped to the caller's company (`src/lib/tenant.ts` holds the per-request tenant;
`store.ts` / `readmodel.ts` / `views.ts` scope by it), with Postgres RLS as a
second line of defense. The inbound webhook resolves the tenant by the recipient
address (`companies.intake_email`). Two endpoints stay outside the session:
`/api/inbound` (mail webhook, `INBOUND_WEBHOOK_SECRET`) and `/api/seed`
(`SEED_TOKEN`) — both fail closed if their secret is unset.

**Demo login** (after `npm run seed`): `demo@example.com` / `example-password`
(override the password with `SEED_DEMO_PASSWORD`).

## Mailbox integration (auto-triage)

Beyond the forward-to-intake webhook, AB Agent reads a connected **Gmail** mailbox
and triages **every** incoming message; pushback/chaser drafts send as real
emails from the same mailbox (`src/lib/mail/`):

- **Two ingestion modes, one processor** (`mail/process.ts`). `forwarded` (the
  `/api/inbound` webhook — a human chose it) ingests + logs. `scanned` (a
  connected mailbox reading everything) runs a **free deterministic prefilter**
  then a **cheap classifier** (`CLASSIFIER_MODEL`, Haiku) before ever spending
  the Opus extraction — so newsletters cost nothing.
- **Event-triggered first** (`POST /api/mail/push`). A provider push
  (Gmail Pub/Sub, Graph subscription) fires this the moment mail arrives; it
  pulls that account's delta and processes it immediately. `POST/GET
  /api/mail/poll` (Vercel cron, every 10 min) is the reconciliation safety-net.
- **Audit log** (`mail_events`). Every message the loop sees is recorded with its
  decision (processed / skipped-by-prefilter / skipped-by-classifier / error) and
  the reason — a missed AB in a watched mailbox is on us, so skips are visible in
  **Settings → Integrations**.
- **Gmail is live** (`mail/google.ts`, `mail/providers.ts`). OAuth connect at
  **Settings → Integrations → Connect** (`/api/mail/connect/google` →
  Google consent → `/callback` stores tokens in `mail_accounts` and kicks off a
  7-day backfill scan). Polling uses `users.history.list` against the stored
  `historyId` cursor, with a recency-scan fallback when the cursor expires.
  Access tokens auto-refresh; a revoked grant flips the account to `error` with
  a Reconnect button. Setup: Google Cloud project → enable **Gmail API** →
  OAuth client (Web) with `<origin>/api/mail/connect/google/callback` as
  redirect URI → set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. Scopes:
  `gmail.readonly` + `gmail.send` (restricted — Testing-mode consent screen with
  test users is enough until a public launch).
- **Outbound send** (`mail/send.ts`, `POST /api/mail/send`). The drawer's
  pushback/chaser composer sends via `users.messages.send`; when the AB arrived
  through the scanned mailbox the reply threads onto the supplier's original
  email (`threadId` + `In-Reply-To` from `abs.source_meta`). Copy / mailto stay
  as fallbacks when no mailbox is connected.
- **Microsoft is still a stub** (`mail/providers.ts`). Implement its
  `listNewMessages()` (Graph delta) the same way; nothing downstream changes.
  Poll and push routes fail closed unless `MAIL_POLL_SECRET` is set.

Migration: `supabase/migrations/0005_mail_integration.sql` (`mail_accounts`,
`mail_events`). Offline tests: `tests/mail-gmail.test.ts` (MIME, normalization,
history/backfill poll paths, send) via the `__setTestGoogleFetch` seam.

## Out of scope (v1 — roadmap)

- Real-time Gmail push (Pub/Sub → `/api/mail/push`) — the 10-min poll cron
  covers ingestion today; Pub/Sub needs a GCP topic + domain verification
- Direct SAP API integration (read or write) — CSV in / CSV out for now
- Email-based teammate invites (owners set a temporary password for now)
- Supplier analytics profiles (the retained history is the raw material for these)

### Known matching limitations (deliberate, v1)

The deterministic matcher (`src/lib/matching.ts`) intentionally does **not** yet
handle these; they are surfaced here rather than silently mis-handled:

- **Partial ABs.** A PO line that no AB position confirms is neither exported nor
  flagged — it just doesn't appear. This is correct for multi-AB POs (a later AB
  confirms it) but means "supplier confirmed 1 of 3 lines" reads as clean until
  the rest arrive. Flagging unconfirmed lines is a product decision (noise vs.
  safety) left open.
- **Article substitution.** A position matched by its number isn't checked for an
  article-code change, so a swapped article on the same line isn't flagged.
- **Zero-priced PO lines.** A PO `unit_price` of 0 (price not yet imported) skips
  the price check, so any confirmed price passes.

Rate limiting (`src/lib/ratelimit.ts`) is in-memory per instance, so it is only
best-effort on serverless; back it with a shared store (Upstash/KV) for real
enforcement.
