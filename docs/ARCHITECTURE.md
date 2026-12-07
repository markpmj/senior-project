# KANSO — Target Architecture (v0.3.1)

> Status: **draft for discussion**. Items marked **[Decision]** are open choices — see
> [§15 Open decisions](#15-open-decisions). Diagrams are Mermaid and render on GitHub.
>
> **v0.3 change — built for 2,500 n8n executions a month.** The browser now talks to
> **Supabase** directly for everything a user clicks (one RPC entry point, `kanso_api`,
> in front of the same `api.*` SQL functions), so browsing costs **no** n8n executions.
> **n8n** is kept for automation that needs the outside world — Claude calls and storage
> cleanup — and is only ever started by the database or a schedule, never by the browser
> (§3, §6). Phases 1–4 originally ran through four n8n API workflows; Phase 4.5 retires them.
>
> **v0.3.1 change — AI portfolio summaries hidden; hourly Worker dropped.** The summary
> box is removed from the Candidate modal and summaries won't be built in Phase 5 (the
> `ai_summary` column and API field stay, unused). The planned hourly n8n Worker had
> nothing left to do, so it's out of the architecture; n8n runs AI · Instant,
> Maintenance · Weekly and Errors only. Phase 6 notification emails are sent from
> **Supabase** (Postgres trigger → pg_net → Edge Function → email API), not n8n (§6.6, D15).
>
> v0.2 made n8n the backend API with Supabase behind it.

---

## 1. Purpose and scope

KANSO is a portfolio-first hiring marketplace for Thai graphic designers. The current
codebase is a **front-end-only prototype**: every screen exists, but all data is hard-coded
in `src/data/seed.js` and nothing persists. This document describes the architecture needed
to turn that prototype into a working product.

### Goals (MVP)

1. Real accounts — sign up / log in as a designer, a recruiter, or both.
2. Designers publish projects (images/video + metadata) to a persistent portfolio.
3. Recruiters create companies and post roles (briefs).
4. Every designer is scored against every live role, with a plain-language explanation.
5. Designers apply to / save roles; recruiters shortlist candidates; both see a pipeline.
6. AI assists with field tagging and the style breakdown. (Portfolio summaries are
   deferred — D14.)
7. Thai + English UI.

### Non-goals (for MVP — later phases)

- In-app messaging and real-time notifications.
- Payments, contracts, invoicing.
- Native mobile apps (the web app should be responsive instead).
- Advanced semantic search (planned as matching v2).

---

## 2. Current state (summary)

| Area | Today | Gap |
|---|---|---|
| UI | 10 routes, 17 shared components, Tailwind design system | Keep — mostly reusable |
| Routing | `react-router-dom` v6, `BrowserRouter` | Add auth guards + onboarding |
| State | `RoleContext` (view + toast), local `useState` per component | Needs server state layer |
| Data | Static `seed.js` imported directly by pages | Needs database + API |
| Auth | None — "Log in" just navigates | Needs real auth + roles |
| Files | Gradient placeholders; upload buttons are inert | Needs object storage |
| Matching | `lib/match.js`, in-browser, partly hard-coded scores | Move server-side, persist |
| AI | Pre-written strings in seed data | Needs a real AI pipeline |
| Quality | No TypeScript, linting, or tests | Add tooling |

Prototype bugs fixed in Phase 0: modal backdrop sat above the dialog and swallowed clicks
on form fields (`Modal.jsx`); inconsistent seeded scores (shortlist 94 vs `SEED_MATCH` 79);
Dashboard "Shortlisted" hard-coded to 0; README described match rings the UI no longer shows.

---

## 3. Architecture overview

**Chosen approach:** React SPA → **Supabase** (Auth, Storage, and Postgres with the
business logic in SQL functions behind one RPC entry point). **n8n** runs automation —
Claude calls and scheduled cleanup — woken only by the database or a clock. Notification
emails (Phase 6) go from Supabase itself, through an Edge Function (§6.6).

### 3.1 System context

```mermaid
flowchart LR
    subgraph Users
        D[Designer]
        R[Recruiter]
    end

    subgraph Hosting["Static hosting (Vercel / Netlify / Cloudflare Pages)"]
        SPA["KANSO SPA<br/>React + Vite + Tailwind"]
    end

    subgraph Supabase
        AUTH[Auth<br/>email + Google]
        RPC["RPC entry point<br/>kanso_api(endpoint, input)"]
        DB[(Postgres<br/>api.* functions · RLS<br/>ai_requests)]
        ST[Storage<br/>project media]
        CRON[pg_cron<br/>database-only chores]
        EF["Edge Function<br/>send-email (Phase 6)"]
    end

    subgraph N8N["n8n (automation only — not reachable from the browser)"]
        AI["KANSO AI · Instant"]
        MT["KANSO Maintenance · Weekly"]
    end

    CLAUDE[Claude API]
    MAIL["Email API<br/>(Resend / Postmark / …)"]

    D --> SPA
    R --> SPA
    SPA -->|"① login / session"| AUTH
    SPA -->|"② every read & write (user's JWT)"| RPC
    RPC --> DB
    SPA -->|"③ upload image to own folder"| ST
    CRON --> DB
    DB -->|"④ new AI request → webhook (pg_net, secret header)"| AI
    AI --> CLAUDE
    AI -->|"write result (worker role)"| DB
    MT --> ST
    DB -->|"⑤ new email_outbox row → pg_net (secret header)"| EF
    EF --> MAIL
    EF -->|"mark sent / failed"| DB
```

### 3.2 Who talks to whom — and why

| Path | Purpose | Why this way |
|---|---|---|
| ① SPA → Supabase Auth | Sign up, log in, refresh session | Supabase Auth gives email + Google login and issues the **JWT** every later call carries |
| ② SPA → `kanso_api` (Supabase RPC) | **All business reads and writes** | One entry point in front of the `api.*` SQL functions; Supabase verifies the JWT and the function gets the caller's id from it. **Costs no n8n executions** (§6.1) |
| ③ SPA → Supabase Storage | Upload images | The browser uploads with the user's own session into their own folder (storage policies), then registers the path through `kanso_api` (§6.5) |
| ④ Postgres → n8n | AI work a user is waiting for (a category for each uploaded image) | The database checks quotas first, then calls a secret n8n webhook — one execution per upload batch, never one per image or click (§6.2) |
| n8n → Claude API | AI image categories | The API key stays inside n8n credentials, never in the browser |
| ⑤ Postgres → Edge Function → email API | Notification emails, e.g. "new applicant" to the recruiter (**Phase 6**) | Sent within seconds of the event, with **no n8n executions**; the email API key stays in Edge Function secrets (§6.6) |

### 3.3 Why this split — the n8n execution budget

n8n Cloud counts every workflow run as an execution, and the plan allows **2,500 a month
(~83 a day)**. When every API call was an execution (v0.2), one designer session cost
~15–25 and a recruiter session ~20–40 — about 100 sessions a month for everyone. Moving
the data path to Supabase makes browsing free; n8n's cost becomes **fixed and capped**
(§6.3).

| Kept from v0.2 | Changed in v0.3 |
|---|---|
| All business rules in `api.*` SQL functions that take the caller's id — tested in `supabase/tests` | The caller's id now comes from the verified JWT inside Postgres (`auth.uid()`), not from n8n |
| One envelope (`{ status, body: { data } \| { error } }`) and the same endpoint names | Called with `supabase.rpc('kanso_api', …)` instead of an n8n webhook per path |
| n8n for AI and background work, prompts editable without redeploying | n8n is started by the database or a schedule only, behind a secret, with daily caps and a monthly budget guard |

---

## 4. Front-end architecture

### 4.1 Principles

1. **Pages never call the backend directly.** All data goes through feature-level hooks
   (`useFeed`, `useMyProjects`, `useDashboard`, …) built on TanStack Query, which call a
   single API client. This let us swap `seed.js` → n8n → Supabase RPC without rewriting
   screens.
2. **Server state ≠ UI state.** Server data lives in TanStack Query's cache; React context
   is only for app-wide UI concerns (active view, toasts, locale).
3. **Feature folders.** Code is grouped by product feature, not by file type.
4. **Typed contract.** Migrate to TypeScript gradually; define request/response types (zod
   schemas) for every API endpoint in one place (today: `src/api/types.ts`).

### 4.2 Proposed folder structure

> Phase 0 status: the data layer already exists in `src/api/` (`types.ts`, `apiClient.ts`,
> `httpApi.ts`, `mock/backend.ts`, `hooks.ts`). Moving pages into feature folders below is
> deferred until a feature is reworked.

```
src/
  app/
    router.tsx            # route table, lazy-loaded pages
    providers.tsx         # QueryClient, Auth, i18n, Toast
    guards/               # RequireAuth, RequireDesigner, RequireRecruiter
    layouts/              # PublicLayout (landing), AppLayout (sidebar + topbar)
  features/
    auth/                 # login, signup, onboarding (choose role, create company)
    portfolio/            # projects CRUD, media upload, AddProjectModal
    discover/             # feed, filters, ProjectModal
    jobs/                 # Find Jobs, JobCard, apply/save
    applications/         # designer pipeline
    profile/              # designer profile view/edit
    dashboard/            # recruiter dashboard
    talent/               # Search Talent, CandidateCard, CandidateModal
    shortlists/
    roles/                # My Roles, PostRoleModal
      └─ each feature: api.ts · hooks.ts · components/ · pages/ · schema.ts (zod)
  shared/
    ui/                   # Modal, Avatar, FieldTag, MatchBadge, MatchRing, Cover, Toast…
    lib/
      rpcClient.ts        # kanso_api transport (see §4.4)
      supabase.ts         # supabase-js — auth, storage, kanso_api
      match.ts            # tier/label helpers (display only — scoring is server-side)
      format.ts
    api/contract.ts       # zod schemas + types for every endpoint
  i18n/
    th.json · en.json
```

### 4.3 Libraries to add

| Need | Library | Notes |
|---|---|---|
| Server state, caching | `@tanstack/react-query` | Replaces ad-hoc `useState` for data |
| Auth + uploads | `@supabase/supabase-js` | Only `auth.*` and `storage.uploadToSignedUrl` |
| Forms + validation | `react-hook-form` + `zod` | Same zod schemas validate API responses |
| i18n | `react-i18next` | Thai/English; fonts already load Noto Sans Thai |
| Types | `typescript` | Gradual (`allowJs: true`) |
| Lint/format | ESLint + Prettier | |
| Tests | Vitest + React Testing Library, Playwright | See §12 |
| Error tracking | Sentry (optional) | |

### 4.4 API client

Screens only use TanStack Query hooks over one `KansoApi` interface; how it reaches
the backend is chosen by `VITE_API_MODE`:

| Mode | Transport | Use |
|---|---|---|
| `supabase` (default from Phase 4.5) | `supabase.rpc('kanso_api', { p_endpoint, p_input })` — `src/api/rpcClient.ts` maps each API path (e.g. `POST /roles/apply`) to its endpoint name | Production and development |
| `mock` | In-browser mock built on `seed.js` with the same rules | Offline work, tests, demos without a backend |
| `http` (legacy) | n8n webhooks per path, as in Phases 1–4 | Kept for rollback until the n8n API workflows are deleted |

- supabase-js sends the user's session token and refreshes it automatically.
- The response envelope (§10.1) is unwrapped in one place; failures become a typed
  `ApiError` with the server's status and code.

### 4.5 Routing and guards

| Route | Access |
|---|---|
| `/` landing, `/login`, `/signup` | Public |
| `/onboarding` | Authenticated, no profile yet |
| `/discover`, `/portfolio`, `/jobs`, `/applications`, `/profile` | Has designer profile |
| `/dashboard`, `/talent`, `/shortlists`, `/roles` | Member of ≥ 1 company |
| `/d/:designerId`, `/p/:projectId` (new) | Public profile / project pages (shareable links) |

Guards use the result of `GET /me` (cached by TanStack Query). The existing "Switch to
recruiter/designer view" stays: a user can hold both a designer profile and a company
membership, and `profiles.active_view` remembers the last one.

---

## 5. Data model (Supabase Postgres)

### 5.1 Entity-relationship diagram

```mermaid
erDiagram
    PROFILES ||--o| DESIGNER_PROFILES : "may be"
    PROFILES ||--o{ COMPANY_MEMBERS : "belongs to"
    COMPANIES ||--o{ COMPANY_MEMBERS : has
    COMPANIES ||--o{ ROLES : posts

    DESIGNER_PROFILES ||--o{ PROJECTS : owns
    PROJECTS ||--o{ PROJECT_MEDIA : has
    PROJECTS ||--o{ PROJECT_FIELDS : "tagged with"
    FIELDS ||--o{ PROJECT_FIELDS : ""
    DESIGNER_PROFILES ||--o{ DESIGNER_FIELD_BREAKDOWN : "derived"
    FIELDS ||--o{ DESIGNER_FIELD_BREAKDOWN : ""

    ROLES ||--o{ ROLE_FIELDS : requires
    FIELDS ||--o{ ROLE_FIELDS : ""

    ROLES ||--o{ MATCH_SCORES : ""
    DESIGNER_PROFILES ||--o{ MATCH_SCORES : ""

    ROLES ||--o{ APPLICATIONS : receives
    DESIGNER_PROFILES ||--o{ APPLICATIONS : submits
    ROLES ||--o{ SAVED_ROLES : ""
    DESIGNER_PROFILES ||--o{ SAVED_ROLES : ""
    ROLES ||--o{ SHORTLISTS : ""
    DESIGNER_PROFILES ||--o{ SHORTLISTS : ""

    PROJECTS ||--o{ APPRECIATIONS : ""
    PROFILES ||--o{ APPRECIATIONS : gives
    PROFILES ||--o{ FOLLOWS : ""
```

### 5.2 Tables

`pk` = primary key, `fk` = foreign key. All tables also get `created_at` / `updated_at`.

**Identity**

| Table | Columns |
|---|---|
| `profiles` | `id` pk/fk → `auth.users`, `display_name`, `display_name_en`, `initials`, `avatar_path`, `location`, `languages text[]`, `active_view` (`designer`\|`recruiter`), `locale` (`th`\|`en`) |
| `designer_profiles` | `user_id` pk/fk, `headline`, `primary_field` fk, `rate_per_day int`, `open_to_work bool`, `bio`, `ai_summary`, `ai_summary_updated_at` (kept but unused — summaries deferred, D14), `cover_path` |
| `companies` | `id` pk, `name`, `initials`, `logo_path`, `location`, `website` |
| `company_members` | `company_id` fk, `user_id` fk, `member_role` (`owner`\|`member`) — pk (company_id, user_id) |

**Taxonomy**

| Table | Columns |
|---|---|
| `fields` | `code` pk (`branding`, `packaging`, `ui-ux`, …), `label_en`, `label_th`, `sort_order` — seeded with today's 10 fields |

**Portfolio**

| Table | Columns |
|---|---|
| `projects` | `id` pk, `designer_id` fk, `title`, `description` (the brief), `role_on_project`, `tools text[]`, `link_url`, `cover_path`, `status` (`draft`\|`published`), `field_depth int`, `views_count`, `appreciations_count`, `published_at` |
| `project_media` | `id` pk, `project_id` fk, `storage_path`, `kind` (`image`\|`video`), `width`, `height`, `sort_order`; **per-image category (Phase 5):** `field_code` fk null — the **confirmed** category, exactly one per image; `field_source` (`ai`\|`designer`); `field_confirmed_at`; the AI's suggestion, kept until the designer decides: `ai_field_code`, `ai_confidence`, `ai_reason`, `ai_request_id` |
| `project_fields` | `project_id` fk, `field_code` fk — pk (project_id, field_code). **Derived from Phase 5:** the set of confirmed image categories in the project, rebuilt whenever one changes (kept as a table so feed and matching queries stay simple) |
| `designer_field_breakdown` | `designer_id` fk, `field_code` fk, `pct int` — **derived** from confirmed image categories (see §7.1) |

**Categories belong to images, not projects (Phase 5).** Each image gets its own
category: the AI suggests one when the image is uploaded, and it only counts once the
designer confirms it (or picks another). A project can only be published when **every**
image has a confirmed category. A project's fields are simply the categories of its
images. Per-image **keywords** are deferred until their design is settled.

**Hiring**

| Table | Columns |
|---|---|
| `roles` | `id` pk, `company_id` fk, `created_by` fk, `title`, `employment_type` (`full_time`\|`contract`\|`freelance`), `location`, `remote bool`, `salary_min`, `salary_max`, `salary_unit` (`month`\|`day`\|`project`), `brief`, `status` (`draft`\|`live`\|`closed`), `published_at` |
| `role_fields` | `role_id` fk, `field_code` fk — pk (role_id, field_code) |
| `match_scores` | `role_id` fk, `designer_id` fk, `score int`, `tier` (`strong`\|`good`\|`possible`\|`stretch`), `explanation`, `algorithm_version`, `computed_at` — pk (role_id, designer_id) |
| `applications` | `id` pk, `role_id` fk, `designer_id` fk, `status` (`applied`\|`viewed`\|`interview`\|`offer`\|`hired`\|`rejected`\|`withdrawn`), `cover_note`, `applied_at` — unique (role_id, designer_id) |
| `application_events` | `id` pk, `application_id` fk, `from_status`, `to_status`, `actor_id`, `at` — status history for the "live status tracker" |
| `saved_roles` | `designer_id` fk, `role_id` fk — pk |
| `shortlists` | `role_id` fk, `designer_id` fk, `added_by` fk, `source` (`manual`\|`suggested`), `note` — pk (role_id, designer_id) |

**AI bookkeeping**

| Table | Columns |
|---|---|
| `ai_requests` | `id` pk, `user_id` fk, `kind` (`tag_images`), `project_id`, `media_ids uuid[]` (≤ 10), `status` (`queued`\|`running`\|`done`\|`failed`\|`skipped`), `created_at`, `finished_at` — one row per upload batch; quotas and the budget guard count these |
| `ai_runs` | `id` pk, `kind` (`tag_images`\|…), `subject_id`, `model`, `prompt_version`, `status` (`ok`\|`refused`\|`error`), `input_tokens`, `output_tokens`, `n8n_execution_id`, `created_at` — traceability and cost tracking |

**Social (Phase 6)**

| Table | Columns |
|---|---|
| `appreciations` | `project_id` fk, `user_id` fk — pk |
| `project_views` | `project_id` fk, `viewer_id` fk null, `viewed_on date` — dedupe per viewer/day |
| `follows` | `follower_id` fk, `followee_id` fk — pk |
| `notifications` | `id`, `user_id`, `type`, `payload jsonb`, `read_at` |
| `email_outbox` | `id` pk, `kind` (`new_application`\|…), `subject_id`, `recipient_ids uuid[]`, `status` (`queued`\|`sent`\|`failed`\|`skipped`), `attempts`, `last_error`, `created_at`, `sent_at` — one row per email to send; the `send-email` Edge Function works it off (§6.6) |
| `conversations`, `messages` | Later phase |

### 5.3 Mapping from today's seed data

| `seed.js` | Becomes |
|---|---|
| `designers[]` | `profiles` + `designer_profiles` |
| `designer.styleBreakdown` | `designer_field_breakdown` (computed, not entered) |
| `designer.fields` | top fields from the breakdown |
| `projects[]` | `projects` + `project_fields` (no `project_media`: demo projects have gradient covers, not images — see §7.1, D10) |
| `roles[]` (company as text) | `companies` + `roles` + `role_fields`; salary string → `salary_min/max/unit` |
| `role.screened` / `role.shortlisted` | computed: count of `match_scores` ≥ 70 / count of `shortlists` |
| `SEED_MATCH` | removed — `match_scores` computed for every pair |
| `shortlist[]` | `shortlists` |
| `matchedForYou` | query: top `match_scores` for the signed-in designer |
| `currentUser` | the authenticated user — **remove the real name/email from seed data** |

`seed.js` becomes `supabase/seed.sql` so the demo data is still available locally and
for presentations.

---

## 6. Backend design — Supabase API, n8n automation

### 6.1 The data path: `kanso_api` (Phase 4.5)

Every screen reaches the database through **one RPC function**:

```sql
-- supabase/migrations/20261202000000_phase4_5_direct_api.sql (simplified)
create function public.kanso_api(p_endpoint text, p_input jsonb default '{}')
returns jsonb language sql security definer set search_path = '' as $$
  select api.dispatch(p_endpoint, (select auth.uid()), coalesce(p_input, '{}'))
$$;
grant execute on function public.kanso_api(text, jsonb) to anon, authenticated;
```

- Supabase verifies the caller's JWT; `auth.uid()` is the signed-in user (or `null`
  signed out). Nothing in the request body can choose a different user.
- `api.dispatch` and every `api.*` function are unchanged from Phases 1–4: each takes
  the caller's id and does its own authorization check — the rule stays
  **"one endpoint = one SQL function that authorizes and does the work"**, tested in
  `supabase/tests`.
- Signed out (`anon`), only the public endpoints answer (`feed`); everything else
  returns the usual `401` envelope.
- The `api` and `matching` schemas are not exposed to the browser; `kanso_api` is the
  only door. RLS stays on every table as a second line of defence (Storage relies on it).
- Worker-only endpoints for n8n (claim an AI batch, save its result — Phase 5) live in a
  separate `api.worker_dispatch`, executable only by the `n8n_api` role, never through
  `kanso_api`.

### 6.2 n8n workflows

n8n is **never called by the browser**. It is woken by the database (a webhook sent by
`pg_net` with a secret header; the URL and secret live in Supabase Vault) or by its own
schedule, and reads/writes through `api.worker_dispatch` with the restricted `n8n_api`
Postgres role.

| Workflow | Trigger | Does | Executions |
|---|---|---|---|
| **KANSO AI · Instant** | Database webhook on a new `ai_requests` row (quota already checked) | **Image categories** while the designer is uploading: claim the batch → **one** Claude call with all its images → save one suggestion per image. The browser polls through `kanso_api` (free) | 1 per **upload batch** (≤ 10 images) |
| **KANSO Maintenance · Weekly** | Schedule, weekly | Deletes drafts abandoned for 7 days and their images, images no project references, old AI request data | 1 per run |
| **KANSO Errors** | n8n Error Workflow of the workflows above | Logs failures (and later alerts) | rare |
Database-only chores — the nightly match-score consistency check, expiring stale
`ai_requests` — run on **pg_cron** inside Supabase and cost no executions.

```mermaid
sequenceDiagram
    participant SPA
    participant DB as Supabase (kanso_api)
    participant N as n8n · AI Instant
    participant C as Claude API

    Note over SPA: designer adds images → each uploads to Storage and is<br/>registered on the draft; ~2 s after the last one:
    SPA->>DB: kanso_api('request_image_tags', {projectId, mediaIds})
    DB->>DB: own draft? ≤ 10 untagged images? quota? budget guard?
    DB-->>SPA: { requestId }
    DB--)N: webhook (pg_net) { requestId } + secret header
    N->>DB: worker: claim batch → image URLs (+ title, brief)
    N->>C: POST /v1/messages — all images in one request (structured output)
    N->>DB: worker: save one suggestion per image + tokens
    loop every ~1.5 s, up to ~45 s
        SPA->>DB: kanso_api('ai_request', {id})
    end
    DB-->>SPA: { status: "done", images: [{ mediaId, field, confidence, reason }] }
```

If a batch can't be sent (cap or budget guard reached, Claude refused or failed), the
images simply have no suggestion: the designer chooses each category from the list.
Uploading and publishing never depend on n8n.

### 6.3 Execution budget (n8n Cloud: 2,500 production executions a month)

| Workflow | Limit | Max executions / month |
|---|---|---|
| AI · Instant | 30 upload batches a day overall, 10 a day per designer, ≤ 10 images per batch | ≤ 930 (however many images) |
| Maintenance + errors | weekly + failures | ~35 |
| **Planned maximum** | | **≤ 965 (39 %)** |
| Headroom for demos, re-runs and testing | | ~1,535 |

Guardrails, all enforced in Postgres so a bug in the SPA can't spend the budget:

- **Batches, not images** — the browser waits ~2 s after the last image is added and
  asks for all new images at once; one execution and one Claude call cover up to 10
  images. (Claude's *token* cost still grows with the number of images — roughly a
  thousand input tokens per image at ~1024 px.)
- **Caps** — the per-designer and global daily limits above are checked before a
  request is stored; over the limit the images get no suggestion and the designer picks
  their categories.
- **Budget guard** — the database counts the webhooks it has sent this month; above
  **2,000** it stops sending instant AI webhooks for the rest of the month ("AI
  suggestions are resting until next month"). Everything else keeps working.
- **Visibility** — a view `n8n_usage_this_month` shows the count without opening n8n.

### 6.4 Database roles

| Role | Can execute | Used by |
|---|---|---|
| `anon`, `authenticated` | `public.kanso_api` only (plus Storage under its policies) | The browser (supabase-js) |
| `n8n_api` | `api.worker_dispatch` (Phase 5); `api.dispatch` until the legacy n8n API workflows are deleted | n8n's Postgres credential |
| `postgres` | everything | migrations, the SQL editor |

### 6.5 File uploads

The browser uploads with the **signed-in user's own session**, straight to Storage. The
bucket's policies only allow writes inside the user's folder (`<user id>/…`), and the
bucket itself limits size (10 MB) and type (JPG / PNG / WebP). The path is then
registered through `kanso_api`, so **no server ever needs the Supabase secret key**.

**From Phase 5, images upload as soon as they're added** (Phases 2–4 uploaded them at
publish), so the AI can suggest each image's category while the designer is still in
the dialog:

1. Adding the first image creates a **draft** — a draft needs no title or fields yet;
   those are checked at publish.
2. Each image uploads and is registered on the draft (`add_project_media`); the batch is
   sent for tagging (§6.2).
3. The designer confirms each suggestion or picks another category
   (`set_media_category {mediaId, field}`) — exactly one per image.
4. `publish_project` requires a title, at least one image, and **a confirmed category on
   every image**; it rebuilds the project's fields from its images and recomputes the
   breakdown and matches.

```mermaid
sequenceDiagram
    participant SPA
    participant DB as Supabase (kanso_api)
    participant ST as Supabase Storage

    SPA->>DB: create_project {} (draft, on the first image)
    DB-->>SPA: 201 draft { id }
    SPA->>ST: upload project-media/{uid}/{projectId}/{random}.jpg (user's token; RLS: own folder only)
    SPA->>DB: add_project_media { projectId, path, width, height }
    DB->>DB: path must be {uid}/{projectId}/…
    SPA->>DB: request_image_tags { projectId, mediaIds } (AI · Instant, §6.2)
    SPA->>DB: set_media_category { mediaId, field } — per image
    SPA->>DB: publish_project { projectId, title, … } — every image confirmed
    Note over SPA,ST: delete_project returns mediaPaths; the SPA deletes those files
```

Draft images sit in the public bucket under unguessable names (as published ones do).
Drafts abandoned for 7 days are deleted with their images by the weekly Maintenance
workflow. Details of the Phase 2 contract: [docs/phase-2-setup.md](phase-2-setup.md).

### 6.6 Notification emails (Phase 6) — sent from Supabase, not n8n (D15)

Emails go out within seconds of the event and cost no n8n executions, so a busy hiring
month can never use up the AI budget (§6.3). The first one: **"new applicant"** to the
recruiter when a designer applies.

```mermaid
sequenceDiagram
    actor D as Designer
    participant DB as Supabase (kanso_api)
    participant EF as Edge Function · send-email
    participant M as Email API
    actor R as Recruiter

    D->>DB: apply_to_role {roleId, note}
    DB->>DB: insert/update applications + event<br/>+ insert email_outbox (new_application, queued)
    DB-->>D: 201 applied (doesn't wait for the email)
    DB--)EF: AFTER INSERT trigger → pg_net POST { outboxId } + secret header
    EF->>DB: load role, designer, recipients
    EF->>M: send
    M--)R: "New applicant for Packaging designer"
    EF->>DB: email_outbox → sent (or failed + error)
    Note over DB: pg_cron every 5 min: retry failed rows (max 3 attempts)
```

- **Write the outbox row in `api.apply_to_role`, in both branches** — a first
  application inserts into `applications`, but re-applying after a withdrawal *updates*
  the existing row, so a plain `INSERT` trigger on `applications` would miss it.
- **Outbox table** `email_outbox` (`id`, `kind`, `subject_id`, `recipient_ids uuid[]`,
  `status` `queued`\|`sent`\|`failed`\|`skipped`, `attempts`, `last_error`, `created_at`,
  `sent_at`) — applying never fails or slows down because of email (pg_net is
  asynchronous), and every email can be retried and audited.
- **Secrets:** the Edge Function URL and shared secret in Supabase Vault (same pattern as
  the AI webhook); the email API key in Edge Function secrets. The function looks up
  recipients' addresses from `auth.users` with the service role — addresses never pass
  through the browser or the outbox.
- **Retries and limits are free:** pg_cron re-sends `failed` rows; Edge Function
  invocations and pg_cron don't touch the n8n budget.
- **Open details for Phase 6:** who receives it (every `company_members` row, or only the
  role's poster); one email per application or a roll-up for busy roles; a per-recruiter
  on/off setting (with the Phase 7 PDPA work); later kinds (status changes to the
  designer).

---

## 7. Matching engine

### 7.1 Style breakdown (derived)

For each designer, count the **confirmed image categories** across their **published**
projects (Phase 5 — unconfirmed AI suggestions never count, D4):

```
pct(f) = images_in_field(f) / total_images × 100      (largest-remainder rounding to 100)
```

A project with 8 packaging shots and 1 typography shot now weighs mostly packaging,
instead of counting both fields once. Recomputed whenever a published project's images
change category, are added or deleted, or the project is published or deleted — then the
designer's match scores are recomputed as before (§7.3).

*Phases 2–4 counted project-level tags instead* (Natwadee's 3 projects carry 6 tags →
50 / 17 / 17 / 16). **Demo projects have no images** (gradient covers), so until they get
sample images (**[Decision D10]**) a published project **without images** keeps counting
its project-level tags as one image each. That keeps the demo designers' breakdowns and
scores unchanged.

### 7.2 Match score v1 (same formula as the prototype, moved server-side)

```
score(designer, role) = min( 99, Σ pct(f) for f in role.fields )

tier:  ≥ 85 strong (teal) · 70–84 good (gold) · 40–69 possible (grey) · < 40 stretch (grey)
```

`explanation` = the coverage note the UI already generates in `coverageNote()` (top
overlapping fields + "N of M brief fields covered"), computed once and stored.

### 7.3 Where it runs

The math lives in **Postgres functions** (`matching.recompute_breakdown`,
`matching.recompute_for_designer`, `matching.recompute_for_role`), called from the
`api.*` functions that change the inputs — nothing outside Postgres re-implements them:

| Event (API endpoint) | Recompute |
|---|---|
| Project published / unpublished / deleted / fields confirmed | that designer's breakdown + matches |
| Role created / fields changed / goes live | that role's matches |
| Role closed | delete its `match_scores` |

A nightly `JOB · matching.consistencyCheck` recomputes everything as a safety net (catches
edits made directly in the Supabase dashboard). **[Decision N4]**: alternatively, use
Postgres triggers so scores update no matter how data changes.

Scale check: 1,000 designers × 100 live roles = 100k rows — trivial for Postgres.

### 7.4 Known weaknesses of v1 and the v2 direction

- A designer with one project in a single field scores 100% in it — add a minimum-portfolio
  rule (e.g. ≥ 3 projects before "Strong") or confidence damping.
- Ignores the *content* of the work and the brief text.
- **v2:** add semantic similarity — embed project descriptions/images and role briefs into
  `pgvector`, then `score = α·field_overlap + β·semantic_similarity + γ·signals`
  (open-to-work, location, rate fit). The embedding step would be another n8n workflow.
  Needs an embeddings provider — **[Decision D6]**.

---

## 8. AI pipeline (in n8n)

### 8.1 Workflows

| Feature | Runs in | Trigger | Input | Output |
|---|---|---|---|---|
| **Image categories** | **KANSO AI · Instant** | Images uploaded in the Add project dialog → `kanso_api('request_image_tags')` (one batch of up to 10 images) → database webhook | The batch's images (public URLs) + the project's title and brief so far | One suggestion per image — `{ images: [{ mediaId, field, confidence, reason }] }` — saved on `project_media.ai_*`; the SPA polls and shows it under each image. The designer confirms it or picks another category; only confirmed categories count (D4) |
| Image keywords | — | **Deferred** — how many keywords and what they're used for isn't designed yet | | |
| Portfolio summary | — | **Deferred and hidden** (D14) — the Candidate modal no longer shows a summary | Headline, breakdown, published projects | `designer_profiles.ai_summary` (kept, unused) |
| Field depth (optional) | — | **Deferred** with summaries | Project content | `projects.field_depth` (0–100) |

Every Claude call uses one shared approach (headers, structured output, refusal
handling) and logs model, prompt version and token usage to `ai_runs`. Cost and the
n8n execution budget are capped in the database (§6.3).

### 8.2 Calling Claude from n8n

Use an **HTTP Request node** against the Messages API. n8n's built-in Anthropic/AI nodes
are fine for simple prompts but may not expose newer request fields (structured outputs,
fallbacks), so the HTTP node gives full control.

- **Model:** chosen in n8n — a `model` value in the workflow's Config node, filled in when
  the workflow is set up (**[Decision D11]**), so it can change without touching the app
  or the database.
- **Request:** `POST https://api.anthropic.com/v1/messages`
- **Headers:** `x-api-key` (stored as an n8n Header Auth credential), `anthropic-version: 2026-10-21`,
  `content-type: application/json`; plus `anthropic-beta: server-side-fallback-2026-07-01`
  with `"fallbacks": "default"` in the body **if the chosen model supports server-side
  fallbacks** (it re-runs a refused request on another model instead of failing).
- **Body** (image categories for one batch, illustrative — one image block per image,
  each preceded by a text block naming its `mediaId`):

```json
{
  "model": "{{ $('Config').item.json.model }}",
  "max_tokens": 4096,
  "output_config": {
    "effort": "low",
    "format": {
      "type": "json_schema",
      "schema": {
        "type": "object",
        "properties": {
          "images": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "mediaId": { "type": "string" },
                "field": { "type": "string", "enum": ["branding", "packaging", "ui-ux", "illustration", "motion", "editorial", "social", "3d", "typography", "art-direction"] },
                "confidence": { "type": "number" },
                "reason": { "type": "string" }
              },
              "required": ["mediaId", "field", "confidence", "reason"],
              "additionalProperties": false
            }
          }
        },
        "required": ["images"],
        "additionalProperties": false
      }
    }
  },
  "messages": [{
    "role": "user",
    "content": [
      { "type": "text", "text": "Image mediaId=7f3e…" },
      { "type": "image", "source": { "type": "url", "url": "https://…/project-media/<uid>/<project>/a1b2.jpg" } },
      { "type": "text", "text": "Image mediaId=9c41…" },
      { "type": "image", "source": { "type": "url", "url": "https://…/project-media/<uid>/<project>/c3d4.jpg" } },
      { "type": "text", "text": "Project title: … Brief: …\nFor each image, choose the ONE creative field it best shows. Return one entry per mediaId." }
    ]
  }]
}
```

Handling the response (Code node in the workflow):

1. If `stop_reason` is `"refusal"`, record `ai_runs.status = 'refused'` and leave those
   images without a suggestion — don't read `content`.
2. Find the block whose `type` is `"text"` (don't assume `content[0]`: the response can
   also contain other block types such as thinking blocks) and `JSON.parse` its `text`.
3. Keep only entries whose `mediaId` belongs to the batch (one per image); the database
   checks this again when saving. Structured outputs can't bound numbers, so the
   database clamps `confidence` to 0–1.
4. Log `model`, prompt version and `usage` tokens to `ai_runs`.
5. On HTTP `429` / `5xx`, use the HTTP node's retry-on-fail setting with backoff; if it
   still fails, mark the request `failed` (the designer picks categories by hand).

Other rules:

- The project-media bucket is public-read, so the image can be passed by URL. For private
  images, download in n8n and send as base64 instead.
- Keep prompts in the workflow (or a `prompts` table) with a `prompt_version` so changes are
  traceable.
- **Human in the loop:** AI suggestions are only suggestions until the designer confirms
  them; every image needs a confirmed category before publishing.
- **Cost control:** AI runs only when images are uploaded, never on page views; batches, daily caps and the budget guard are in §6.3.

---

## 9. Key flows

### 9.1 Sign-up and onboarding

```mermaid
sequenceDiagram
    actor U as User
    participant SPA
    participant Auth as Supabase Auth
    participant DB as Supabase (kanso_api)

    U->>SPA: Sign up (email or Google)
    SPA->>Auth: signUp()
    Auth-->>SPA: session (JWT)
    SPA->>DB: get_me (user's JWT)
    DB->>DB: api.get_me(auth.uid()) — creates empty profile if missing
    DB-->>SPA: { profile, designer: null, companies: [] }
    SPA->>U: /onboarding — "I'm a designer" / "I'm hiring" / both
    alt Designer
        SPA->>DB: create_designer_profile {headline, field, location, rate}
        SPA->>U: redirect /portfolio
    else Recruiter
        SPA->>DB: create_company {name, location} — caller becomes owner
        SPA->>U: redirect /dashboard
    end
```

### 9.2 Upload images → AI categories → confirm → publish → matching

```mermaid
sequenceDiagram
    actor D as Designer
    participant SPA
    participant DB as Supabase (kanso_api)
    participant ST as Storage
    participant N as n8n
    participant AI as Claude API

    D->>SPA: Open Add project, add images
    SPA->>DB: create_project {} (draft, on the first image)
    SPA->>ST: upload each image (user's token, own folder)
    SPA->>DB: add_project_media {projectId, path} — per image
    SPA->>DB: request_image_tags {projectId, mediaIds} — one batch, quota checked
    DB--)N: webhook (AI · Instant)
    N->>AI: all images in one request → one category per image
    N->>DB: save suggestions on each image + ai_runs
    SPA->>DB: poll ai_request → suggestion under each image
    D->>SPA: confirm each suggestion or pick another category
    SPA->>DB: set_media_category {mediaId, field} — per image
    D->>SPA: title, brief, Publish
    SPA->>DB: publish_project — every image confirmed? → project fields from images,<br/>recompute breakdown + matches
    DB-->>SPA: 200 published
```

### 9.2b Discover by creative field

- **All work** — project cards, newest first, as today.
- **A field chip (e.g. Packaging)** — **every published image whose confirmed category is
  Packaging**, newest first, from all designers; each image card shows its designer and
  opens its project. The feed endpoint gains an image mode for this
  (`feed {field, mode: 'images'}` returning images with their project and designer;
  keyset-paginated like the project feed).
- Demo projects have no images, so they appear under **All work** only until they get
  sample images (D10).

### 9.3 Post a role → screening

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant SPA
    participant DB as Supabase (kanso_api)

    R->>SPA: Fill PostRoleModal (fields, salary, brief)
    SPA->>DB: create_role — checks company membership, scores every designer
    DB-->>SPA: { role }
    SPA->>DB: dashboard {roleId}
    DB-->>SPA: stats + top matches + funnel
```

### 9.4 Apply and shortlist

- **Apply:** `POST /roles/apply {roleId}` → `api.apply_to_role` inserts `applications` +
  `application_events`. Recruiter status changes (`POST /applications/status`) add
  events, shown as a timeline in the designer's Applications tab. From Phase 6 it also
  queues a "new applicant" email to the recruiter (§6.6).
- **Save:** `POST /roles/save` / `POST /roles/unsave`.
- **Shortlist:** `POST /shortlists` / `POST /shortlists/remove`. "Suggested by KANSO" = `source='suggested'`,
  optionally created for `strong` matches by a background job. Shortlists stay private
  to the company (D5, decided in Phase 4).

---

## 10. API contract (`kanso_api` endpoints)

### 10.1 Conventions

- Call: `supabase.rpc('kanso_api', { p_endpoint: 'apply_to_role', p_input: { roleId } })`.
  supabase-js sends the user's session token; signed out, only public endpoints answer.
- Every call returns an envelope `{ "status": 201, "body": { "data": … } }` or
  `{ "status": 409, "body": { "error": { "code": "already_applied", "message": "…" } } }`.
  The SPA unwraps it in one place (`src/api/rpcClient.ts`).
- Status codes: `200/201` ok · `400` validation · `401` not logged in · `403` not allowed ·
  `404` not found · `409` conflict (e.g. already applied) · `429` rate limited · `500` error.
- Lists: `limit` + cursor pagination where needed; the response includes `nextCursor`.
- Ids always go in the input (`{ "projectId": … }`), never in a name or path.

### 10.2 Endpoints

The SPA still names each call by a REST-style path (below); `rpcClient.ts` maps it to the
endpoint name passed to `kanso_api`. The same paths were n8n webhook paths in Phases 1–4
(**fixed paths, ids in the body or query** — n8n prefixes paths that contain `:id` with an
internal UUID, so the clean URL returned 404).

| Method & path | SQL function | Screen |
|---|---|---|
| **Account** | | |
| `GET /me` | `api.get_me` | guards, sidebar, profile |
| `POST /onboarding/designer` | `api.create_designer_profile` | onboarding |
| `POST /onboarding/company` | `api.create_company` | onboarding |
| `PATCH /me` · `PATCH /me/designer-profile` | `api.update_profile` · `api.update_designer_profile` | My Profile |
| **Portfolio & Discover** | | |
| `GET /feed?field=&cursor=` (Phase 5: `mode=images` with a field → images in that category) | `api.feed` | Discover |
| `GET /projects/one?id=` | `api.get_project` | ProjectModal |
| `GET /me/projects` | `api.my_projects` | My Portfolio, Profile |
| `POST /projects` · `POST /projects/update` · `POST /projects/delete` | `api.create_project` · `api.update_project` · `api.delete_project` | AddProjectModal |
| (browser → Storage directly, §6.5) | — | uploads |
| `POST /projects/media` | `api.add_project_media` | uploads |
| `POST /projects/tag-images` · `GET /ai/request?id=` (Phase 5) | `api.request_image_tags` (→ n8n AI · Instant) · `api.ai_request` | AddProjectModal |
| `POST /media/category` (Phase 5) | `api.set_media_category` | AddProjectModal, My Portfolio |
| `POST /projects/publish` | `api.publish_project` | AddProjectModal |
| `GET /designers/one?id=` | `api.get_designer` | CandidateModal, public profile |
| **Designer hiring** | | |
| `GET /jobs?type=&remote=` | `api.jobs_for_me` | Find Jobs, "Matched for you" |
| `POST /roles/apply` · `POST /roles/withdraw` | `api.apply_to_role` · `api.withdraw_application` | JobCard, Applications |
| `POST /roles/save` · `POST /roles/unsave` | `api.save_role` / `api.unsave_role` | JobCard |
| `GET /me/applications` → `{ applied, saved }` | `api.my_applications` | Applications |
| **Recruiter** | | |
| `GET /dashboard?roleId=` | `api.dashboard` | Dashboard |
| `GET /talent?roleId=&field=&openOnly=&minScore=&q=` | `api.search_talent` | Search Talent |
| `GET /roles/mine` | `api.my_roles` (with screened/shortlisted counts) | My Roles |
| `POST /roles` · `POST /roles/update` | `api.create_role` · `api.update_role` | PostRoleModal |
| `GET /shortlists?roleId=` | `api.shortlists` | Shortlists |
| `POST /shortlists` · `POST /shortlists/remove` | `api.add_shortlist` / `api.remove_shortlist` | CandidateCard, CandidateModal |
| `GET /applicants?roleId=` | `api.applicants` | Applicants |
| `POST /applications/status` | `api.set_application_status` | Applicants |

---

## 11. Security and privacy

### 11.1 Authorization rules (enforced in `api.*` functions; mirrored in RLS)

| Data | Read | Write |
|---|---|---|
| `profiles` (public columns) | everyone | owner |
| Email, private contact | owner only (keep in `auth.users`, not `profiles`) | owner |
| `designer_profiles`, published `projects` | everyone **[Decision D3: public vs logged-in only]** | owner |
| Draft `projects` | owner | owner |
| `roles` (live) | everyone | company members |
| `match_scores` | the designer (own rows); members of the role's company | system only |
| `applications` | applicant; members of the role's company | applicant creates/withdraws; company changes status |
| `shortlists` | company members | company members |
| `saved_roles` | owner | owner |

### 11.2 Supabase and n8n measures

| Secret | Lives in | Never in |
|---|---|---|
| Claude API key | n8n credential | the browser, git, Supabase |
| n8n webhook URL + shared secret | Supabase Vault (read by the trigger function) and an n8n Header Auth credential | the browser |
| `n8n_api` Postgres password | n8n credential | anywhere else |
| Supabase service-role key | nowhere — not needed (uploads use the user's session) | — |
| In the browser | the publishable (anon) key and the user's own session token | — |

- **One door for the browser:** `kanso_api` is the only function `anon`/`authenticated`
  may execute; the `api` and `matching` schemas aren't exposed.
- **Least-privilege worker role:** `n8n_api` can execute `api.worker_dispatch` only — no
  tables, not the user endpoints (after the legacy workflows are deleted).
- **n8n is not public:** AI workflows are reached only by the database webhook (secret
  header) or a schedule, so no one can spend the execution budget from outside.
- **Quotas in SQL:** per-user and global daily caps and the monthly budget guard (§6.3).
- **n8n editor** protected (owner account + 2FA); set a strong `N8N_ENCRYPTION_KEY`.

### 11.3 Other measures

- Storage: `project-media` is **public-read** (the UI already warns "anyone with the link
  can open them"); uploads go straight from the browser to the user's own `{user_id}/…`
  folder (storage policies); the bucket enforces size and type limits.
- Validate input in the SPA and again in the `api.*` functions and table constraints.
- **Thailand PDPA** (Personal Data Protection Act B.E. 2562): privacy notice and consent at
  sign-up, ability to export and delete one's data (both can be n8n workflows), data
  minimisation, stated retention period. Disclose that portfolio content is processed by an
  AI provider.

---

## 12. Quality and testing

| Layer | Tool | What |
|---|---|---|
| Unit | Vitest | match tier/label helpers, formatters, zod schemas |
| Component | React Testing Library | cards, modals, forms, empty states |
| Database | `supabase test db` (pgTAP) | every `api.*` function: happy path **and** forbidden cases; matching functions |
| Live | `npm run check:live` (`scripts/check-live.js`) | the real Supabase project: `kanso_api` signed out / in, envelope, auth failures, the portfolio and pipeline paths with a test account |
| End-to-end | Playwright | sign-up → publish project → recruiter sees match → apply → shortlist |
| Static | ESLint, Prettier, `tsc --noEmit` | on every PR |

---

## 13. Environments and delivery

### 13.1 Environments

| Environment | Front end | n8n | Supabase |
|---|---|---|---|
| Local | `npm run dev` (port 5180); `VITE_API_MODE=mock` needs no backend | shared n8n Cloud workspace (only AI and maintenance use it) | the dev Supabase project; DB tests run in PGlite (`npm test`) |
| Staging | Preview deploy per PR | same n8n Cloud workspace, staging workflows inactive by default | Supabase project "kanso-staging" |
| Production | Main branch deploy | n8n Cloud (2,500 executions a month) | Supabase project "kanso-prod" |

### 13.2 Hosting n8n **[Decision N1 — decided: n8n Cloud, 2,500 executions a month]**

| Option | Notes |
|---|---|
| **n8n Cloud (in use)** | Zero ops. Fits because website traffic no longer runs through n8n (§3.3); n8n's use is capped at ~965 executions a month (§6.3) |
| Self-hosted (fallback) | No execution limit; you manage updates, backups and security. Worth it only if AI volume outgrows the plan |

### 13.3 Version control for workflows

- Repository layout:

```
/                     Vite app
supabase/
  migrations/         schema + api.* functions (SQL)
  seed.sql
  tests/              pgTAP tests
n8n/
  workflows/          exported workflow JSON, one file per workflow
  README.md           how to import, required credentials, env vars
api-tests/            Bruno/Postman collection
docs/
```

- Export after changes: `n8n export:workflow --all --separate --output=n8n/workflows/`
  (credentials are **not** exported — document the required ones in `n8n/README.md`).
- Import into staging/production with `n8n import:workflow`, then activate.
- Schema changes only via migration files.

### 13.4 Configuration

| Where | Variables |
|---|---|
| SPA (`.env`, public) | `VITE_API_MODE=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (legacy `http` mode also `VITE_API_BASE_URL`) |
| Supabase Vault | n8n AI webhook URL + shared secret (Phase 5); `send-email` Edge Function URL + shared secret (Phase 6) |
| Edge Function secrets | Email API key, sender address, shared secret (Phase 6) |
| n8n credentials | Postgres (`n8n_api` role), Anthropic API key (Header Auth), webhook secret (Header Auth) |
| n8n environment | `N8N_ENCRYPTION_KEY` |

- SPA hosting must rewrite all paths to `index.html` (required by `BrowserRouter`).
- CI (GitHub Actions): lint → typecheck → unit tests → build; SQL tests against a local
  Supabase; API collection against staging after workflow import.

### 13.5 Non-functional targets

| Concern | Target / approach |
|---|---|
| Latency | Simple API calls < 500 ms p95; keep workflows short; heavy work async |
| Performance | Discover paginated (infinite scroll); resized thumbnails; route-level code splitting |
| Localisation | All UI strings in `th.json` / `en.json`; field labels from the `fields` table |
| Accessibility | Keyboard-operable modals and toggles, focus trap, labelled inputs, contrast checks on tier colours |
| Responsiveness | Sidebar collapses to a drawer below `lg` (currently fixed 256px) |
| Observability | `n8n_usage_this_month` view + n8n execution log + Error Workflow (alerts to email/LINE/Discord); Supabase logs; Sentry on the SPA; `ai_runs` for AI cost |

---

## 14. Roadmap

| Phase | Deliverable | Key work |
|---|---|---|
| **0. Foundations** ✅ | Clean base | Install Git + Node; init repo; ESLint/Prettier; TypeScript setup; fix modal bug and seed inconsistencies; add `apiClient` + hooks over a mock backend that reads `seed.js` |
| **1. Platform + accounts** ✅ | Real login | Supabase project + schema; `GET /me`, onboarding endpoints; route guards |
| **2. Portfolio** ✅ | Persistent work | Projects + images (direct uploads with storage policies) + style breakdown + public feed + demo accounts; My Portfolio, Profile, Discover — see [phase-2-setup.md](phase-2-setup.md) |
| **3. Roles & matching** ✅ | Core value | Roles endpoints; `matching.*` SQL functions; Find Jobs, Dashboard, Search Talent, My Roles; demo roles — see [phase-3-setup.md](phase-3-setup.md) |
| **4. Pipeline** ✅ | Hiring loop | Applications (optional note, withdraw, status timeline), saved roles, private shortlists, recruiter Applicants page — see [phase-4-setup.md](phase-4-setup.md) |
| **4.5 Direct data path** | Fit the 2,500-execution plan | `kanso_api` RPC entry point; SPA talks to Supabase directly (`VITE_API_MODE=supabase`); `check:live` against Supabase; switch off the four n8n API workflows — see [phase-4-5-setup.md](phase-4-5-setup.md) |
| **5. AI** | "KANSO does the matching" | **Per-image categories** (one per image, confirmed before publish; project fields and the style breakdown derived from them); images upload into a draft as they're added; `ai_requests`, quotas and budget guard, `api.worker_dispatch`; n8n **AI · Instant** (a category for each uploaded image, one execution per batch) + **Maintenance · Weekly** + **Errors**; image mode in Discover; `ai_runs`. No portfolio summaries (D14) |
| **6. Social** | Engagement | Appreciations, views, follows; notification emails sent from Supabase — `email_outbox` + pg_net → `send-email` Edge Function → email API, starting with "new applicant" to the recruiter (§6.6) |
| **7. Hardening** | Launch-ready | PDPA flows, i18n, responsive sidebar, E2E tests, production deploy; delete the legacy n8n API workflows and `http` mode |

---

## 15. Open decisions

| # | Decision | Options | Recommendation |
|---|---|---|---|
| ~~D1~~ | Backend approach | **Decided: Supabase for the data path, n8n for automation (v0.3)** | — |
| ~~N1~~ | n8n hosting | **Decided: n8n Cloud, 2,500 executions a month** (§13.2) | — |
| ~~N2~~ | Reads and writes direct from Supabase? | **Decided (v0.3): all of them**, through `kanso_api` — browsing costs no executions | — |
| ~~N3~~ | JWT verification in n8n | **No longer needed** — Supabase verifies the JWT for `kanso_api`; n8n is reached only by the database or a schedule | — |
| N4 | Match recomputation trigger | Called from `api.*` functions + nightly job · Postgres triggers | Called from `api.*` + nightly pg_cron check |
| N5 | DB access from n8n | Postgres node + `api.worker_dispatch` · Supabase node per table | Postgres node + `api.worker_dispatch` |
| N6 | n8n budget numbers | Daily AI caps, budget-guard threshold (§6.3) | Start with 30/day overall, 10/day per designer, guard at 2,000; tune from `n8n_usage_this_month` |
| D2 | TypeScript migration | Now (Phase 0) · later · never | Now, gradually |
| D3 | Are portfolios visible without logging in? | Public · logged-in only | Public (shareable links help designers) |
| ~~D4~~ | Do unconfirmed AI tags count toward matching? | **Decided: only after confirmation** — and every image needs a confirmed category before publishing | — |
| ~~D5~~ | Are designers told when shortlisted? | **Decided (Phase 4): no** — shortlists are private to the company; designers follow their application status instead | — |
| D6 | Embeddings provider for matching v2 | Voyage AI · OpenAI · open-source model | Defer until v1 is live |
| D7 | Can one account be both designer and recruiter? | Yes (as prototype) · separate accounts | Yes — keep the view switch |
| D8 | Front-end hosting | Vercel · Netlify · Cloudflare Pages | Any with PR previews |
| D9 | Messaging | In-app · email hand-off · defer | Email hand-off for MVP |
| D10 | Demo projects in the image era | Upload sample images to the demo projects · keep them image-less (project-level tags, All work only) | Sample images, so the image feed and per-image breakdowns cover the demo too |
| D11 | Claude model for image categories | Set in the n8n Config node | **Owner decides in n8n** — the design doesn't depend on it |
| D12 | Categories per image | Exactly one · one main + extras | **Exactly one** (Phase 5) — revisit if images often show several fields |
| D13 | Image keywords | How many per image; shown only, or saved and searchable | **Deferred** — designed later |
| ~~D14~~ | AI portfolio summaries | **Decided (v0.3.1): hidden, not built in Phase 5** — the Candidate modal box, Landing bullet and README mention are removed; `designer_profiles.ai_summary` and the API's `aiSummary` field stay so it can come back without a migration | — |
| ~~D15~~ | How Phase 6 notification emails are sent | **Decided (v0.3.1): from Supabase** — `email_outbox` row → pg_net → `send-email` Edge Function → email API, retries by pg_cron; real-time and no n8n executions (§6.6). Rejected: an hourly n8n Worker with a `jobs` queue (up to an hour late, +465 executions a month) and a per-email n8n webhook (1 execution per email, competes with AI) | — |
| D16 | Email provider | Resend · Postmark · SendGrid · other | Any with an HTTP API and a free tier; pick at the start of Phase 6 |
