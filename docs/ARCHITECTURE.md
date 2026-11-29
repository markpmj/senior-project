# Folio — Target Architecture (Draft v0.2)

> Status: **draft for discussion**. Items marked **[Decision]** are open choices — see
> [§15 Open decisions](#15-open-decisions). Diagrams are Mermaid and render on GitHub.
>
> **v0.2 change:** the backend is now **n8n** (API + orchestration + AI calls) with
> **Supabase** as the database, auth and file storage behind it.

---

## 1. Purpose and scope

Folio is a portfolio-first hiring marketplace for Thai graphic designers. The current
codebase is a **front-end-only prototype**: every screen exists, but all data is hard-coded
in `src/data/seed.js` and nothing persists. This document describes the architecture needed
to turn that prototype into a working product.

### Goals (MVP)

1. Real accounts — sign up / log in as a designer, a recruiter, or both.
2. Designers publish projects (images/video + metadata) to a persistent portfolio.
3. Recruiters create companies and post roles (briefs).
4. Every designer is scored against every live role, with a plain-language explanation.
5. Designers apply to / save roles; recruiters shortlist candidates; both see a pipeline.
6. AI assists with field tagging, the style breakdown, and portfolio summaries.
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

**Chosen approach:** React SPA → **n8n** (backend API, business logic, AI orchestration)
→ **Supabase** (Postgres, Auth, Storage) and the **Claude API**.

### 3.1 System context

```mermaid
flowchart LR
    subgraph Users
        D[Designer]
        R[Recruiter]
    end

    subgraph Hosting["Static hosting (Vercel / Netlify / Cloudflare Pages)"]
        SPA["Folio SPA<br/>React + Vite + Tailwind"]
    end

    subgraph N8N["n8n (backend)"]
        WH["Webhook workflows<br/>/api/v1/*"]
        SUB["Sub-workflows<br/>auth · errors · matching"]
        JOBS["Background workflows<br/>AI summaries · schedules"]
    end

    subgraph Supabase
        AUTH[Auth<br/>email + Google]
        DB[(Postgres<br/>tables + SQL functions)]
        ST[Storage<br/>project media, avatars]
    end

    CLAUDE[Claude API]

    D --> SPA
    R --> SPA
    SPA -->|"① login / session (supabase-js)"| AUTH
    SPA -->|"② HTTPS + Bearer JWT"| WH
    SPA -->|"③ upload image to own folder (user's session)"| ST
    WH --> SUB
    SUB -->|verify token| AUTH
    SUB -->|"Postgres node: call SQL functions"| DB
    WH -->|"HTTP Request node"| CLAUDE
    JOBS --> DB
    JOBS --> CLAUDE
```

### 3.2 Who talks to whom — and why

| Path | Purpose | Why this way |
|---|---|---|
| ① SPA → Supabase Auth | Sign up, log in, refresh session | n8n is not an identity provider. Supabase Auth gives email + Google login and issues a **JWT** the SPA sends to n8n |
| ② SPA → n8n webhooks | **All business reads and writes, and AI** | Single backend entry point; logic lives in n8n workflows |
| ③ SPA → Supabase Storage | Upload images | Large files should not stream through n8n. The browser uploads with the user's own session into their own folder (storage policies), then registers the path with n8n (§6.5) |
| n8n → Supabase Postgres | Data access | Through the Postgres node calling SQL functions (§6.4) |
| n8n → Claude API | AI tagging and summaries | API key stays inside n8n credentials, never in the browser |

**[Decision N2]** Optionally let the SPA read *public* data (Discover feed, public
profiles) straight from Supabase with RLS, to save n8n executions and latency. The
default in this document is "everything through n8n".

### 3.3 Why n8n works here — and what to watch

| Strength | Watch out for |
|---|---|
| Visual workflows — easy to demo and explain | Each API call = one workflow execution → added latency (tens to hundreds of ms) and, on n8n Cloud, counts against the plan's execution quota |
| Built-in Supabase, Postgres, HTTP, Schedule, Webhook nodes | Authorization is **your** responsibility in every workflow (n8n uses privileged DB credentials, which bypass RLS) |
| Same tool handles API, background jobs and AI | Workflows are JSON — need a discipline for version control and review |
| Easy to change AI prompts without redeploying the SPA | No type safety between SPA and API — document and test the contract |

The design below addresses each "watch out" item: a shared auth sub-workflow (§6.2), SQL
functions that take the caller's `user_id` (§6.4), exported workflows in git (§13), and an
API contract with tests (§10, §12).

---

## 4. Front-end architecture

### 4.1 Principles

1. **Pages never call the backend directly.** All data goes through feature-level hooks
   (`useFeed`, `useMyProjects`, `useDashboard`, …) built on TanStack Query, which call a
   single API client. This lets us swap `seed.js` → n8n without rewriting screens.
2. **Server state ≠ UI state.** Server data lives in TanStack Query's cache; React context
   is only for app-wide UI concerns (active view, toasts, locale).
3. **Feature folders.** Code is grouped by product feature, not by file type.
4. **Typed contract.** Migrate to TypeScript gradually; define request/response types (zod
   schemas) for every n8n endpoint in one place.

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
      apiClient.ts        # fetch wrapper for n8n (see §4.4)
      supabase.ts         # supabase-js — auth + storage upload only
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

One small module owns every call to n8n:

- Base URL from `VITE_API_BASE_URL` (e.g. `https://n8n.example.com/webhook/api/v1`).
- Reads the current Supabase session and sends `Authorization: Bearer <access_token>`.
- Parses the standard response envelope (§10.1) and throws a typed `ApiError` on failure.
- On `401`, refreshes the Supabase session once and retries, then redirects to `/login`.
- Validates responses with the zod schema from `shared/api/contract.ts` in development.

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
| `designer_profiles` | `user_id` pk/fk, `headline`, `primary_field` fk, `rate_per_day int`, `open_to_work bool`, `bio`, `ai_summary`, `ai_summary_updated_at`, `cover_path` |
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
| `project_media` | `id` pk, `project_id` fk, `storage_path`, `kind` (`image`\|`video`), `width`, `height`, `sort_order` |
| `project_fields` | `project_id` fk, `field_code` fk, `source` (`designer`\|`ai`), `confidence numeric`, `confirmed bool` — pk (project_id, field_code) |
| `designer_field_breakdown` | `designer_id` fk, `field_code` fk, `pct int` — **derived** (see §7.1) |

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
| `ai_runs` | `id` pk, `kind` (`suggest_fields`\|`summarize_designer`\|…), `subject_id`, `model`, `prompt_version`, `status` (`ok`\|`refused`\|`error`), `input_tokens`, `output_tokens`, `n8n_execution_id`, `created_at` — traceability and cost tracking |

**Social (Phase 6)**

| Table | Columns |
|---|---|
| `appreciations` | `project_id` fk, `user_id` fk — pk |
| `project_views` | `project_id` fk, `viewer_id` fk null, `viewed_on date` — dedupe per viewer/day |
| `follows` | `follower_id` fk, `followee_id` fk — pk |
| `notifications` | `id`, `user_id`, `type`, `payload jsonb`, `read_at` |
| `conversations`, `messages` | Later phase |

### 5.3 Mapping from today's seed data

| `seed.js` | Becomes |
|---|---|
| `designers[]` | `profiles` + `designer_profiles` |
| `designer.styleBreakdown` | `designer_field_breakdown` (computed, not entered) |
| `designer.fields` | top fields from the breakdown |
| `projects[]` | `projects` + `project_fields` (+ `project_media` when real images exist) |
| `roles[]` (company as text) | `companies` + `roles` + `role_fields`; salary string → `salary_min/max/unit` |
| `role.screened` / `role.shortlisted` | computed: count of `match_scores` ≥ 70 / count of `shortlists` |
| `SEED_MATCH` | removed — `match_scores` computed for every pair |
| `shortlist[]` | `shortlists` |
| `matchedForYou` | query: top `match_scores` for the signed-in designer |
| `currentUser` | the authenticated user — **remove the real name/email from seed data** |

`seed.js` becomes `supabase/seed.sql` so the demo data is still available locally and
for presentations.

---

## 6. Backend design (n8n)

### 6.1 Workflow types

| Type | Trigger | Examples |
|---|---|---|
| **API workflow** | Webhook node (`/api/v1/...`), responds with "Respond to Webhook" node | `GET /feed`, `POST /projects`, `GET /dashboard` |
| **Sub-workflow** | Execute Workflow Trigger — called by other workflows | `auth.verify`, `errors.respond`, `ai.callClaude`, `matching.recompute` |
| **Background workflow** | Schedule Trigger, or called asynchronously by an API workflow | `ai.summarizeDesigner`, nightly consistency check, orphaned-media cleanup |

Naming convention: `API · POST /projects/publish`, `SUB · auth.verify`,
`JOB · ai.summarizeDesigner`. Use n8n tags `api`, `sub`, `job`, and the feature name.

### 6.2 Standard shape of every API workflow

```mermaid
flowchart LR
    A["Webhook<br/>POST /projects/publish"] --> B["Execute: SUB · auth.verify<br/>→ user_id, designer?, company_ids"]
    B -->|401| X["Execute: SUB · errors.respond"]
    B --> C["Validate input<br/>(IF / Code node)"]
    C -->|400| X
    C --> D["Postgres node<br/>select api.publish_project($user_id, $id)"]
    D -->|"error: forbidden / not_found"| X
    D --> E["Optional async step<br/>(Execute JOB without waiting)"]
    E --> F["Respond to Webhook<br/>200 { data }"]
```

1. **Webhook** — production URL only (never the `/webhook-test/` URL in the SPA); CORS
   restricted to the Folio origin(s); response mode = "Respond to Webhook node".
2. **Authenticate** — `SUB · auth.verify` (§6.3) returns the caller's `user_id` and roles,
   or a `401`.
3. **Validate** — required fields, types, lengths, enums. Reject early with `400`.
4. **Do the work** — call one SQL function, passing `user_id` explicitly (§6.4).
5. **Kick off slow work asynchronously** (AI summaries, notifications) — don't make the
   user wait.
6. **Respond** with the standard envelope (§10.1).
7. **Error branch** — every node that can fail routes to `SUB · errors.respond`; set a
   workflow-level Error Workflow that logs failures.

### 6.3 Authentication in n8n — `SUB · auth.verify`

The SPA sends the Supabase access token as `Authorization: Bearer <jwt>`.

| Option | How | Trade-off |
|---|---|---|
| **A (start here)** | HTTP Request node → `GET {SUPABASE_URL}/auth/v1/user` with headers `apikey: <anon key>` and `Authorization: Bearer <jwt>` | Simple and always correct (Supabase validates the token); one extra network call per request |
| B (optimise later) | Verify the JWT signature inside n8n (Webhook "JWT Auth" or a Code/JWT node) using the Supabase project's signing key | No extra call; must handle key configuration and rotation yourself |

After verification, one SQL call loads the caller context:
`api.get_caller_context(user_id)` → `{ user_id, has_designer_profile, company_ids[] }`.
Workflows use it for role checks (e.g. recruiter-only endpoints). **[Decision N3]**

### 6.4 Data access from n8n

n8n connects with privileged credentials, so **Row-Level Security does not protect these
calls**. The rule is therefore:

> **Every API workflow calls exactly one SQL function in the `api` schema, passing the
> verified `user_id` as the first argument. The function performs the authorization check
> and the query.**

```sql
-- example shape (illustrative)
create function api.publish_project(p_user_id uuid, p_project_id uuid)
returns jsonb language plpgsql security definer as $$
begin
  if not exists (select 1 from projects
                 where id = p_project_id and designer_id = p_user_id) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  update projects set status = 'published', published_at = now()
   where id = p_project_id;
  perform matching.recompute_for_designer(p_user_id);
  return jsonb_build_object('id', p_project_id, 'status', 'published');
end $$;
```

Why SQL functions instead of many n8n nodes:

- Authorization and business rules live in one testable place (§12).
- One round-trip per request — faster than chaining several Supabase nodes.
- Joins and aggregates (dashboard, talent search) are natural in SQL.
- Workflows stay thin and readable: verify → validate → call → respond.

| n8n node | Use for |
|---|---|
| **Postgres node** (recommended) | Calling `api.*` functions; connect with a dedicated DB role that only has `EXECUTE` on the `api` schema |
| Supabase node | Quick prototypes / simple single-table admin workflows |
Keep RLS enabled on all tables anyway — it still protects Storage and any direct reads
allowed under **[Decision N2]**.

### 6.5 File uploads (as built in Phase 2)

The browser uploads with the **signed-in user's own session**, straight to Storage. The
bucket's policies only allow writes inside the user's folder (`<user id>/…`), and the
bucket itself limits size (10 MB) and type (JPG / PNG / WebP). n8n then only records the
path — so **n8n never needs the Supabase secret key**. (The earlier plan had n8n issue
signed upload URLs; this is simpler and keeps the secret out of n8n.)

```mermaid
sequenceDiagram
    participant SPA
    participant N as n8n
    participant ST as Supabase Storage

    SPA->>N: POST /projects {title, fields, …}
    N-->>SPA: 201 draft { id }
    SPA->>ST: upload project-media/{uid}/{projectId}/{random}.jpg (user's token; RLS: own folder only)
    SPA->>N: POST /projects/media { projectId, path, width, height }
    N->>N: api.add_project_media() — path must be {uid}/{projectId}/…
    SPA->>N: POST /projects/publish { projectId }
    Note over SPA,ST: POST /projects/delete returns mediaPaths; the SPA deletes those files
```

Details and the full contract: [docs/phase-2-setup.md](phase-2-setup.md).

---

## 7. Matching engine

### 7.1 Style breakdown (derived)

For each designer, count the field tags across their **published** projects (only
`confirmed` tags — **[Decision D4]**):

```
pct(f) = round( tags_in_field(f) / total_tags × 100 )
```

This matches the intent of the prototype — e.g. Natwadee's 3 projects carry 6 tags
(Packaging ×3, Branding, Typography, Illustration) → 50 / 17 / 17 / 16, exactly her seeded
breakdown. The other designers' seeded breakdowns were hand-written and don't follow this
formula (Pavina's 2 projects would give Branding 50 / Art Direction 25 / Typography 25,
not 46 / 23 / 19 / 12), so regenerating them from projects will change some demo scores.

### 7.2 Match score v1 (same formula as the prototype, moved server-side)

```
score(designer, role) = min( 99, Σ pct(f) for f in role.fields )

tier:  ≥ 85 strong (teal) · 70–84 good (gold) · 40–69 possible (grey) · < 40 stretch (grey)
```

`explanation` = the coverage note the UI already generates in `coverageNote()` (top
overlapping fields + "N of M brief fields covered"), computed once and stored.

### 7.3 Where it runs

The math lives in **Postgres functions** (`matching.recompute_breakdown`,
`matching.recompute_for_designer`, `matching.recompute_for_role`). n8n **calls** them —
it doesn't re-implement them — from the `api.*` functions that change the inputs:

| Event (API workflow) | Recompute |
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

| Workflow | Trigger | Sync? | Input | Output |
|---|---|---|---|---|
| `API · POST /projects/suggest-fields` | Designer clicks "Let Folio suggest more fields" | **Sync** — response returned to the SPA (few seconds; show a spinner) | Cover image URL + title + brief + fields already chosen | `{ suggestions: [{ field, confidence, reason }] }`, also stored in `project_fields` (`source='ai'`, `confirmed=false`) |
| `JOB · ai.summarizeDesigner` | Started (without waiting) after publish/unpublish; debounced to ≤ 1 run/hour per designer | Async | Designer's published projects + breakdown | `designer_profiles.ai_summary` |
| `JOB · ai.fieldDepth` (optional) | After publish | Async | Project content | `projects.field_depth` (0–100) |

All three call one shared sub-workflow, `SUB · ai.callClaude`, so model, headers, error
handling and logging (`ai_runs`) are defined once.

### 8.2 Calling Claude from n8n

Use an **HTTP Request node** against the Messages API. n8n's built-in Anthropic/AI nodes
are fine for simple prompts but may not expose newer request fields (structured outputs,
fallbacks), so the HTTP node gives full control.

- **Request:** `POST https://api.anthropic.com/v1/messages`
- **Headers:** `x-api-key` (stored as an n8n Header Auth credential), `anthropic-version: 2026-10-21`,
  `anthropic-beta: server-side-fallback-2026-07-01`, `content-type: application/json`
- **Body** (suggest-fields, illustrative):

```json
{
  "model": "claude-opus-5-5",
  "max_tokens": 2048,
  "fallbacks": "default",
  "output_config": {
    "effort": "low",
    "format": {
      "type": "json_schema",
      "schema": {
        "type": "object",
        "properties": {
          "suggestions": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "field": { "type": "string", "enum": ["branding", "packaging", "ui-ux", "illustration", "motion", "editorial", "social", "3d", "typography", "art-direction"] },
                "confidence": { "type": "number" },
                "reason": { "type": "string" }
              },
              "required": ["field", "confidence", "reason"],
              "additionalProperties": false
            }
          }
        },
        "required": ["suggestions"],
        "additionalProperties": false
      }
    }
  },
  "messages": [{
    "role": "user",
    "content": [
      { "type": "image", "source": { "type": "url", "url": "{{ $json.coverPublicUrl }}" } },
      { "type": "text", "text": "Title: {{ $json.title }}\nBrief: {{ $json.description }}\nAlready tagged: {{ $json.fields }}\nSuggest which of the allowed creative fields this project also belongs to." }
    ]
  }]
}
```

Handling the response (Code node in `SUB · ai.callClaude`):

1. If `stop_reason` is `"refusal"`, record `ai_runs.status = 'refused'` and return a
   friendly "couldn't suggest fields" result — don't read `content`.
2. Find the block whose `type` is `"text"` (don't assume `content[0]`: the response can
   also contain other block types such as thinking blocks) and `JSON.parse` its `text`.
3. Log `model`, prompt version and `usage` tokens to `ai_runs`.
4. On HTTP `429` / `5xx`, use the HTTP node's retry-on-fail setting with backoff.

Other rules:

- The project-media bucket is public-read, so the image can be passed by URL. For private
  images, download in n8n and send as base64 instead.
- Keep prompts in the workflow (or a `prompts` table) with a `prompt_version` so changes are
  traceable.
- **Human in the loop:** AI suggestions are only suggestions until the designer confirms
  them. "Categorised by Folio" in the UI shows confirmed tags only.
- **Cost control:** AI runs only on explicit actions (suggest, publish), never on page views;
  rate-limit `suggest-fields` per user (e.g. 20/day).

---

## 9. Key flows

### 9.1 Sign-up and onboarding

```mermaid
sequenceDiagram
    actor U as User
    participant SPA
    participant Auth as Supabase Auth
    participant N as n8n
    participant DB

    U->>SPA: Sign up (email or Google)
    SPA->>Auth: signUp()
    Auth-->>SPA: session (JWT)
    SPA->>N: GET /me (Bearer JWT)
    N->>DB: api.get_me(user_id) — creates empty profile if missing
    N-->>SPA: { profile, designer: null, companies: [] }
    SPA->>U: /onboarding — "I'm a designer" / "I'm hiring" / both
    alt Designer
        SPA->>N: POST /onboarding/designer {headline, field, location, rate}
        N->>DB: api.create_designer_profile(user_id, …)
        SPA->>U: redirect /portfolio
    else Recruiter
        SPA->>N: POST /onboarding/company {name, location}
        N->>DB: api.create_company(user_id, …) — caller becomes owner
        SPA->>U: redirect /dashboard
    end
```

### 9.2 Publish a project → AI suggestions → matching

```mermaid
sequenceDiagram
    actor D as Designer
    participant SPA
    participant N as n8n
    participant ST as Storage
    participant DB
    participant AI as Claude API

    D->>SPA: Fill AddProjectModal
    SPA->>N: POST /projects (draft)
    N->>DB: api.create_project(user_id, …)
    SPA->>ST: upload media (user's token, own folder)
    SPA->>N: POST /projects/media {projectId, path}
    D->>SPA: "Let Folio suggest more fields"
    SPA->>N: POST /projects/suggest-fields {projectId}
    N->>AI: image + brief → JSON suggestions
    N->>DB: store suggestions (unconfirmed) + ai_runs
    N-->>SPA: { suggestions }
    D->>SPA: confirm some, click Publish
    SPA->>N: POST /projects/publish {projectId, confirmedFields}
    N->>DB: api.publish_project → recompute breakdown + matches
    N--)N: start JOB · ai.summarizeDesigner (no wait)
    N-->>SPA: 200 published
```

### 9.3 Post a role → screening

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant SPA
    participant N as n8n
    participant DB

    R->>SPA: Fill PostRoleModal (fields, salary, brief)
    SPA->>N: POST /roles
    N->>DB: api.create_role(user_id, …) — checks company membership, recomputes matches
    N-->>SPA: { role }
    SPA->>N: GET /dashboard?roleId=…
    N->>DB: api.dashboard(user_id, role_id)
    N-->>SPA: stats + top matches + funnel
```

### 9.4 Apply and shortlist

- **Apply:** `POST /roles/apply {roleId}` → `api.apply_to_role` inserts `applications` +
  `application_events`. Recruiter status changes (`POST /applications/status`) add
  events, shown as a timeline in the designer's Applications tab.
- **Save:** `POST /roles/save` / `POST /roles/unsave`.
- **Shortlist:** `POST /shortlists` / `POST /shortlists/remove`. "Suggested by Folio" = `source='suggested'`,
  optionally created for `strong` matches by a background job. **[Decision D5]**: is a
  designer notified when shortlisted?

---

## 10. API contract (n8n webhooks)

### 10.1 Conventions

- Base: `https://<n8n-host>/webhook/api/v1`
- Auth: `Authorization: Bearer <supabase access token>` on every endpoint except public ones.
- JSON in, JSON out. Success: `{ "data": … }`. Failure: `{ "error": { "code": "forbidden", "message": "…" } }`.
- Status codes: `200/201` ok · `400` validation · `401` not logged in · `403` not allowed ·
  `404` not found · `409` conflict (e.g. already applied) · `429` rate limited · `500` error.
- Lists: `?limit=` + cursor (`?cursor=`) pagination; response includes `nextCursor`.
- Each endpoint has a zod schema in `src/shared/api/contract.ts` and a request in the API
  test collection (§12).

### 10.2 Endpoints

**Paths are fixed; ids never go in the path.** An n8n webhook whose path has a
route parameter (`/projects/:id/publish`) is registered as
`/webhook/<webhook uuid>/projects/:id/publish`, so the clean URL returns 404
(found in Phase 2). Ids go in the JSON body for writes (`{ "projectId": … }`)
and in the query string for reads (`?id=…`). Writes use `POST` with a verb path
(`/projects/delete`) instead of `PATCH`/`DELETE` on an id path.

| Method & path | SQL function | Screen |
|---|---|---|
| **Account** | | |
| `GET /me` | `api.get_me` | guards, sidebar, profile |
| `POST /onboarding/designer` | `api.create_designer_profile` | onboarding |
| `POST /onboarding/company` | `api.create_company` | onboarding |
| `PATCH /me` · `PATCH /me/designer-profile` | `api.update_profile` · `api.update_designer_profile` | My Profile |
| **Portfolio & Discover** | | |
| `GET /feed?field=&cursor=` | `api.feed` | Discover |
| `GET /projects/one?id=` | `api.get_project` | ProjectModal |
| `GET /me/projects` | `api.my_projects` | My Portfolio, Profile |
| `POST /projects` · `POST /projects/update` · `POST /projects/delete` | `api.create_project` · `api.update_project` · `api.delete_project` | AddProjectModal |
| (browser → Storage directly, §6.5) | — | uploads |
| `POST /projects/media` | `api.add_project_media` | uploads |
| `POST /projects/suggest-fields` | — (Claude) + `api.store_field_suggestions` | AddProjectModal |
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

### 11.2 n8n-specific measures

- **Secrets** (Supabase service-role key, Postgres password, Claude API key) only in n8n
  credentials; set a strong `N8N_ENCRYPTION_KEY`; never paste keys into node parameters.
- **Least-privilege DB role** for n8n: `EXECUTE` on `api` schema only, no direct table
  access, not the `postgres` superuser.
- **CORS**: restrict each webhook's allowed origins to the Folio domains.
- **Rate limiting**: put n8n behind a reverse proxy / Cloudflare with per-IP limits; add
  per-user limits for AI endpoints in SQL (`ai_runs` count).
- **n8n editor** protected (owner account + 2FA), not exposed on the same hostname as
  webhooks if possible.
- **Don't leak internals**: `errors.respond` returns generic messages; details go to logs.

### 11.3 Other measures

- Storage: `project-media` is **public-read** (the UI already warns "anyone with the link
  can open them"); uploads only via signed URLs to `{user_id}/…` paths; size and MIME limits
  checked in n8n before signing.
- Validate input in n8n and again with constraints/checks in Postgres.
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
| API | Bruno or Postman collection (committed to git) | every n8n endpoint against the dev instance: status codes, envelope, auth failures |
| End-to-end | Playwright | sign-up → publish project → recruiter sees match → apply → shortlist |
| Static | ESLint, Prettier, `tsc --noEmit` | on every PR |

---

## 13. Environments and delivery

### 13.1 Environments

| Environment | Front end | n8n | Supabase |
|---|---|---|---|
| Local | `npm run dev` (port 5180) | Docker (`n8nio/n8n`) | `supabase start` (Docker) + `seed.sql` |
| Staging | Preview deploy per PR | n8n staging instance | Supabase project "folio-staging" |
| Production | Main branch deploy | n8n production instance | Supabase project "folio-prod" |

### 13.2 Hosting n8n **[Decision N1]**

| Option | Notes |
|---|---|
| **Self-hosted (recommended)** — Docker on Railway / Render / a small VPS, with its own Postgres for n8n's internal data | No per-execution billing — important because every website request is an execution; you manage updates and backups |
| n8n Cloud | Zero ops; check the plan's monthly execution limit against expected API traffic |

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
| SPA (`.env`, public) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL` |
| n8n credentials | Postgres (n8n DB role), Supabase service-role key (Storage), Anthropic API key (Header Auth) |
| n8n environment | `N8N_ENCRYPTION_KEY`, `WEBHOOK_URL`, `SUPABASE_URL`, allowed CORS origins |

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
| Observability | n8n execution log + Error Workflow (alerts to email/LINE/Discord); Sentry on the SPA; `ai_runs` for AI cost |

---

## 14. Roadmap

| Phase | Deliverable | Key work |
|---|---|---|
| **0. Foundations** ✅ | Clean base | Install Git + Node; init repo; ESLint/Prettier; TypeScript setup; fix modal bug and seed inconsistencies; add `apiClient` + hooks over a mock backend that reads `seed.js` |
| **1. Platform + accounts** | Real login | Supabase project + schema; n8n instance; `SUB · auth.verify`, `SUB · errors.respond`; `GET /me`, onboarding endpoints; route guards |
| **2. Portfolio** | Persistent work | Projects + images (direct uploads with storage policies) + style breakdown + public feed + demo accounts; My Portfolio, Profile, Discover via n8n — see [phase-2-setup.md](phase-2-setup.md) |
| **3. Roles & matching** | Core value | Roles endpoints; `matching.*` SQL functions; Find Jobs, Dashboard, Search Talent, My Roles; demo roles — see [phase-3-setup.md](phase-3-setup.md) |
| **4. Pipeline** | Hiring loop | Applications (optional note, withdraw, status timeline), saved roles, private shortlists, recruiter Applicants page — see [phase-4-setup.md](phase-4-setup.md) |
| **5. AI** | "Folio does the matching" | `SUB · ai.callClaude`, suggest-fields, summarize job, `ai_runs` |
| **6. Social** | Engagement | Appreciations, views, follows, notifications |
| **7. Hardening** | Launch-ready | PDPA flows, rate limits, i18n, responsive sidebar, E2E tests, production deploy |

---

## 15. Open decisions

| # | Decision | Options | Recommendation |
|---|---|---|---|
| ~~D1~~ | Backend approach | **Decided: n8n + Supabase** | — |
| N1 | n8n hosting | Self-hosted · n8n Cloud | Self-hosted (no per-execution billing) |
| N2 | Public reads direct from Supabase? | All via n8n · public reads direct with RLS | All via n8n for MVP; revisit if latency/executions hurt |
| N3 | JWT verification in n8n | Call Supabase `/auth/v1/user` · verify signature in n8n | Call Supabase first; optimise later |
| N4 | Match recomputation trigger | Called from `api.*` functions + nightly job · Postgres triggers | Called from `api.*` + nightly job |
| N5 | DB access node | Postgres node + `api.*` functions · Supabase node per table | Postgres node + functions |
| D2 | TypeScript migration | Now (Phase 0) · later · never | Now, gradually |
| D3 | Are portfolios visible without logging in? | Public · logged-in only | Public (shareable links help designers) |
| D4 | Do unconfirmed AI tags count toward matching? | Yes · only after confirmation | Only after confirmation |
| ~~D5~~ | Are designers told when shortlisted? | **Decided (Phase 4): no** — shortlists are private to the company; designers follow their application status instead | — |
| D6 | Embeddings provider for matching v2 | Voyage AI · OpenAI · open-source model | Defer until v1 is live |
| D7 | Can one account be both designer and recruiter? | Yes (as prototype) · separate accounts | Yes — keep the view switch |
| D8 | Front-end hosting | Vercel · Netlify · Cloudflare Pages | Any with PR previews |
| D9 | Messaging | In-app · email hand-off · defer | Email hand-off for MVP |
