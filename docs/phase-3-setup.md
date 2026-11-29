# Phase 3 setup — roles and matching

Phase 3 adds roles (job briefs), match scores, and the screens that use them:
**Find Jobs** and **Matched for you** for designers; **My Roles**, **Post a role**,
**Dashboard** and **Search Talent** for recruiters. It builds on
[Phase 1](phase-1-setup.md) and [Phase 2](phase-2-setup.md): same Supabase
project, same n8n credential, same API base URL. **Nothing new needs to be sent
back**; just say when it's live.

Apply, Save and Shortlist stay switched off in live mode until Phase 4 (pipeline).

| Part | Where | Time |
|---|---|---|
| A | Supabase: run the Phase 3 script (+ recommended demo roles) | ~10 min |
| B | n8n: import the third workflow | ~10 min |
| C | API contract and how matching works | reference |
| D | Test | ~10 min |
| E | Removing the demo roles later | — |

---

## Part A — Supabase

### A1. Run the Phase 3 script

1. **SQL Editor → New query**.
2. Paste the whole file
   [`supabase/migrations/20261130000000_phase3_roles.sql`](../supabase/migrations/20261130000000_phase3_roles.sql)
   and click **Run** → "Success. No rows returned".
3. Check in **Table Editor**: new tables `roles`, `role_fields`, `match_scores`.

What it adds:

| Object | Purpose |
|---|---|
| `roles` | a company's job briefs: title, type, location, remote, salary range, brief; `live` or `closed` |
| `role_fields` | the creative fields a role needs (1–5) — what portfolios are matched on |
| `match_scores` | one score per (live role, designer with published work); recalculated automatically |
| new `api.dispatch` endpoints | `jobs`, `my_roles`, `create_role`, `close_role`, `dashboard`, `talent` |

It replaces `api.dispatch` with a version that still includes every Phase 1 and
Phase 2 endpoint, so the earlier workflows keep working unchanged. It also
scores any work that's already published (for when roles are added later).

### A2. (Recommended) Load the demo roles

So Find Jobs has briefs and the demo designers have scores:

1. **SQL Editor → New query**, paste
   [`supabase/seed/demo_roles.sql`](../supabase/seed/demo_roles.sql), **Run**.
2. Check: `select count(*) from roles;` → **5**, and
   `select count(*) from match_scores;` → **30** (5 roles × 6 demo designers, if
   you loaded the Phase 2 demo accounts; plus any real designers with published work).

This creates one demo recruiter (`demo.recruiter@folio.example`, **no password —
nobody can log in as them**), 5 demo companies (Siam Kitchen Co., Ari Studio,
River Books, Klong Wallet, Bangkok Biennale) and one live role each. Running it
twice is harmless. Removal: [Part E](#part-e--removing-the-demo-roles).

---

## Part B — n8n

Import it as a **third** workflow — keep "Folio API" (Phase 1) and
"Folio API · Portfolio" (Phase 2) as they are.

1. **Workflows → Create → ⋯ → Import from file** →
   [`n8n/workflows/folio-api-roles.json`](../n8n/workflows/folio-api-roles.json).
2. **Config** node: same two values as in the other workflows (`supabaseUrl`,
   `supabaseAnonKey`). Easiest: open the Portfolio workflow's Config node and copy them.
3. **Run api.dispatch** node: select the same Postgres credential as the other
   workflows (user `n8n_api.<project ref>`; n8n may have named it **Postgres account**).
4. **Save**, then **Publish / Activate**.

The six endpoints — all need a signed-in user:

| Webhook | Calls | Used by |
|---|---|---|
| `GET api/v1/jobs` | `jobs` | Find Jobs, "Matched for you" on Discover |
| `GET api/v1/roles/mine` | `my_roles` | My Roles, the role pickers on Dashboard and Search Talent |
| `POST api/v1/roles` | `create_role` | Post a role |
| `POST api/v1/roles/close` | `close_role` | My Roles → Close |
| `GET api/v1/dashboard` | `dashboard` | Dashboard |
| `GET api/v1/talent` | `talent` | Search Talent |

Same shape as before (Route → Config → Verify token → `api.dispatch` →
Respond). GET endpoints take their input from the query string, POST endpoints
from the JSON body. As in Phase 2, **no ids in paths** — the role id is
`roleId` in the query or body.

---

## Part C — API contract

Base URL and envelope as before (`{ "data": … }` / `{ "error": { code, message } }`).

### How matching works

```
score(designer, role) = min(99, Σ style-breakdown % of the role's fields)
tier: ≥ 85 strong · 70–84 good · 40–69 possible · < 40 stretch
```

A designer's style breakdown is the share of each field across their published
projects (Phase 2). Example: Natwadee's projects are 50 % Packaging, 17 %
Branding, 17 % Illustration and 16 % Typography; the Packaging designer brief
needs Packaging + Branding + Typography → 50 + 17 + 16 = **83 (good)**.

Scores are stored in `match_scores` and kept up to date by the database:

| When | What is rescored |
|---|---|
| A designer publishes or deletes a project | that designer, against every live role |
| A role is posted | that role, against every designer with published work |
| A role is closed | its scores are removed |

Only designers with at least one published project get scores.

### Role

Every endpoint returns roles in this shape:

```json
{
  "id": "…", "title": "Packaging designer",
  "company": "Siam Kitchen Co.", "companyId": "…", "companyInitials": "SC",
  "location": "Bangkok", "employmentType": "Full-time", "remote": false,
  "salary": "฿45,000 – 65,000 / month", "salaryMin": 45000, "salaryMax": 65000, "salaryUnit": "month",
  "fields": ["Branding", "Packaging", "Typography"],
  "brief": "Warm, shelf-ready packaging is the whole point of this brand.",
  "live": true, "status": "live", "publishedAt": "…"
}
```

### `GET /jobs` (designer)

Query: `filter` = `all` (default) · `full_time` · `freelance` · `remote`;
`sort` = `match` (default: best match first) · `recent`; `limit` 1–60 (default 60).

→ live roles, each with:

```json
{ "…role…": "…", "applied": false, "saved": false,
  "match": { "score": 83, "tier": "good",
             "explanation": "Your Packaging and Branding work fits this brief — 3 of 3 brief fields covered." } }
```

`match` is `null` until the designer has published work. `applied` and `saved`
are always `false` until Phase 4.

### `GET /roles/mine` (recruiter)

→ every role of every company you belong to (live first), each with
`screened` (designers scoring ≥ 70) and `shortlisted` (`0` until Phase 4).

### `POST /roles`

```json
{ "title": "Packaging designer", "employmentType": "full_time", "location": "Bangkok",
  "remote": false, "salaryMin": 45000, "salaryMax": 65000, "salaryUnit": "month",
  "fields": ["Packaging", "Branding"], "brief": "…", "companyId": "…" }
```

→ **201** with the role (as in `/roles/mine`), live immediately and already
scored. `employmentType` is `full_time` · `contract` · `freelance`;
`salaryUnit` is `month` · `day` · `project`; salary is optional; 1–5 `fields`.
`companyId` is only needed when you belong to more than one company
(**400** `choose_company` otherwise). **403** `no_company` without a company,
`not_member` for someone else's company.

### `POST /roles/close`

`{ "roleId": "…" }` → the role with `live: false`. Its scores are removed and it
disappears from Find Jobs. **404** if it isn't your company's role.

### `GET /dashboard?roleId=…`

```json
{
  "role": { "…": "…" },
  "stats": { "openRoles": 2, "strongMatches": 1, "shortlisted": 0, "autoScreened": 7 },
  "funnel": { "sourced": 7, "cleared": 2, "shortlisted": 0 },
  "candidates": [ { "designer": { "…": "…" }, "score": 83, "tier": "good",
                    "explanation": "Their Packaging and Branding work fits this brief — …",
                    "shortlisted": false } ]
}
```

The top 12 candidates, best first. Each `designer` has the card fields plus
`aiSummary`, `bio`, `styleBreakdown` and up to 6 published `projects`
(`id`, `title`, `fields`, `coverPath`, `coverStyle`). **404** if it isn't your
company's role.

### `GET /talent?roleId=…`

Optional: `field` (label or code), `openOnly=true`, `minScore` (0–99), `q`
(name, headline or field — not location). → up to 60 candidates, best first,
same shape as on the dashboard.

---

## Part D — Test

1. **Automated:** `npm run check:live` now also checks every Phase 3 route
   (signed out → 401). With `SMOKE_TEST_EMAIL` / `SMOKE_TEST_PASSWORD` set, it
   also calls Find Jobs as the test user.

2. **By hand** — log in as your test user as in Phase 1 Part D (`$token`), then:

   ```powershell
   $h = @{ Authorization = "Bearer $token" }
   (Invoke-RestMethod "$API/jobs?limit=3" -Headers $h).data | Select-Object title, company, salary, @{n='score';e={$_.match.score}}
   (Invoke-RestMethod "$API/roles/mine" -Headers $h).data | Select-Object title, live, screened
   ```

   Expected: three demo roles (score empty unless the test user has published
   work), then your own roles (empty until you post one).

   Sign-in tokens last **1 hour**. If a call that worked before now returns
   401 "Sign in to continue.", log in again and rebuild `$h`.

3. **In the app** — see the checklist in the pull request, or ask Claude.

### Troubleshooting

| Symptom | Check |
|---|---|
| 404 on `/jobs`, `/roles/…`, `/dashboard` or `/talent` | the Roles workflow is imported, its webhook paths are exactly as above, and it's published |
| 401 on every call, also `/me` | token expired (1 hour): log in again |
| 401 on Phase 3 calls but `/me` works | **Config** node in the Roles workflow still has the placeholder values |
| 500 on every Phase 3 call | n8n **Executions** → **Run api.dispatch**: credential not selected, or the Phase 3 script wasn't run (`unknown_endpoint` would be a 404) |
| Find Jobs is empty | no live roles: load the demo roles (A2) or post one |
| Every match is empty | the user has no published projects — publish one first |

---

## Part E — Removing the demo roles

When you no longer want demo content (e.g. before launch), run in the SQL Editor —
**companies first**, then the demo users:

```sql
delete from public.companies where created_by in (select id from public.profiles where is_demo);
delete from auth.users where id in (select id from public.profiles where is_demo);
```

The first line removes the 5 demo companies and, by cascade, their roles and
match scores. The second removes the demo recruiter and the 6 demo designers
(Phase 2). Real accounts, companies and roles are untouched.
