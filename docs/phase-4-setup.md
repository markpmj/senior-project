# Phase 4 setup — the hiring pipeline

Phase 4 turns on **Apply**, **Save** and **Shortlist**, and adds an
**Applicants** page for recruiters. Designers apply with an optional note,
can withdraw, and follow each application's status as a timeline. Recruiters
move applicants through *viewed → interview → offer → hired* (or *rejected*)
and keep private shortlists. It builds on Phases 1–3: same Supabase project,
same n8n credential, same API base URL. **Nothing new needs to be sent back**;
just say when it's live.

| Part | Where | Time |
|---|---|---|
| A | Supabase: run the Phase 4 script | ~5 min |
| B | n8n: import the fourth workflow | ~10 min |
| C | API contract and the status rules | reference |
| D | Test | ~10 min |

---

## Part A — Supabase

1. **SQL Editor → New query**.
2. Paste the whole file
   [`supabase/migrations/20261201000000_phase4_pipeline.sql`](../supabase/migrations/20261201000000_phase4_pipeline.sql)
   and click **Run** → "Success. No rows returned".
3. Check in **Table Editor**: new tables `applications`, `application_events`,
   `saved_roles`, `shortlists`.

What it adds:

| Object | Purpose |
|---|---|
| `applications` | one per (role, designer): status, optional note (≤ 500 characters) |
| `application_events` | every status change, with who made it and when — the designer's timeline |
| `saved_roles` | roles a designer saved for later |
| `shortlists` | a company's private shortlist per role, with an optional note — **designers never see it** |
| new `api.dispatch` endpoints | `my_applications`, `apply_to_role`, `withdraw_application`, `save_role`, `unsave_role`, `applicants`, `set_application_status`, `shortlists`, `add_shortlist`, `remove_shortlist` |

It also updates three Phase 3 functions so Find Jobs, My Roles and the
Dashboard return real `applied`, `saved`, `shortlisted` and `applicants`
values (they were always `false` / `0` in Phase 3), and replaces `api.dispatch`
with a version that keeps every earlier endpoint. No demo data is needed.

---

## Part B — n8n

Import it as a **fourth** workflow — keep the other three as they are.

1. **Workflows → Create → ⋯ → Import from file** →
   [`n8n/workflows/folio-api-pipeline.json`](../n8n/workflows/folio-api-pipeline.json).
2. **Config** node: the same two values as the other workflows (`supabaseUrl`,
   `supabaseAnonKey`) — copy them from another workflow's Config node.
   **Don't skip this**: with the placeholders, every call returns 401.
3. **Run api.dispatch** node: select the same Postgres credential as the other
   workflows (user `n8n_api.<project ref>`; n8n may call it **Postgres account**).
4. **Save**, then **Publish / Activate**.

The ten endpoints — all need a signed-in user:

| Webhook | Calls | Who |
|---|---|---|
| `GET api/v1/me/applications` | `my_applications` | designer — Applications page |
| `POST api/v1/roles/apply` | `apply_to_role` | designer |
| `POST api/v1/roles/withdraw` | `withdraw_application` | designer |
| `POST api/v1/roles/save` | `save_role` | designer |
| `POST api/v1/roles/unsave` | `unsave_role` | designer |
| `GET api/v1/applicants` | `applicants` | recruiter — Applicants page |
| `POST api/v1/applications/status` | `set_application_status` | recruiter |
| `GET api/v1/shortlists` | `shortlists` | recruiter — Shortlists page |
| `POST api/v1/shortlists` | `add_shortlist` | recruiter |
| `POST api/v1/shortlists/remove` | `remove_shortlist` | recruiter |

`GET` and `POST /shortlists` are two webhook nodes on the same path with
different methods — that's allowed. As before, ids go in the query or body,
never the path.

---

## Part C — API contract

Base URL and envelope as before (`{ "data": … }` / `{ "error": { code, message } }`).

### Status rules

```
applied ──► viewed ──► interview ──► offer ──► hired
   │           │           │           │
   └───────────┴───────────┴───────────┴──► rejected        (recruiter)
any status except hired / rejected ──► withdrawn            (designer)
withdrawn ──► applied                                        (designer applies again)
```

Recruiters may set `viewed`, `interview`, `offer`, `hired` or `rejected` in
any order (to undo a mistake), but not on a withdrawn application (**409**
`withdrawn`). Setting the current status again does nothing. Every real
change adds an event.

### Application

Appears inside jobs (`application`) and applicants:

```json
{ "id": "…", "status": "interview", "coverNote": "I love snack packaging.",
  "appliedAt": "…", "updatedAt": "…",
  "events": [ { "from": null, "to": "applied", "at": "…" },
              { "from": "applied", "to": "viewed", "at": "…" },
              { "from": "viewed", "to": "interview", "at": "…" } ] }
```

### Designer

| Call | Input | Result |
|---|---|---|
| `GET /me/applications` | — | `{ applied: [job], saved: [job] }`, newest first; roles that closed since stay listed (`live: false`) |
| `POST /roles/apply` | `{ roleId, note? }` | **201** the job (`applied: true`, `application`); **409** `already_applied`; **404** if the role isn't live; **403** `no_designer_profile`; applying after withdrawing reopens it (**200**) |
| `POST /roles/withdraw` | `{ roleId }` | the job; **409** `cannot_withdraw` once hired or rejected |
| `POST /roles/save` | `{ roleId }` | the job (`saved: true`); live roles only |
| `POST /roles/unsave` | `{ roleId }` | the job (`saved: false`) |

`GET /jobs` (Phase 3) now returns real `applied`, `saved` and `application`.

### Recruiter

| Call | Input | Result |
|---|---|---|
| `GET /applicants?roleId=` | — | every application to your role (withdrawn last, best match first): the application plus `designer`, `score`, `tier`, `explanation`, `shortlisted` |
| `POST /applications/status` | `{ applicationId, status }` | the applicant; **400** `invalid_status`, **409** `withdrawn`, **404** if not your company's |
| `GET /shortlists?roleId=` | `roleId` optional | `[{ designer, role, score, explanation, note, suggested, addedAt }]` across your roles |
| `POST /shortlists` | `{ roleId, designerId, note? }` | `{ shortlisted: true }`; adding again keeps the earlier note |
| `POST /shortlists/remove` | `{ roleId, designerId }` | `{ shortlisted: false }` |

`GET /roles/mine` and `GET /dashboard` now count `shortlisted` and
`applicants` (withdrawn applications don't count); dashboard candidates and
Search Talent results carry real `shortlisted` and `applied` flags.

**Privacy:** shortlists are never returned to the designer, and row-level
security hides the table from them (decision D5).

---

## Part D — Test

1. **Automated:** `npm run check:live` now also checks every Phase 4 route
   (signed out → 401). With `SMOKE_TEST_EMAIL` / `SMOKE_TEST_PASSWORD` set, it
   reads the test user's applications and shortlists.

2. **By hand** — log in as your test user as in Phase 1 Part D (`$token`), then:

   ```powershell
   $h = @{ Authorization = "Bearer $token" }
   $role = (Invoke-RestMethod "$API/jobs?limit=1" -Headers $h).data[0]
   $body = @{ roleId = $role.id } | ConvertTo-Json
   (Invoke-RestMethod -Method Post "$API/roles/save" -Headers $h -ContentType "application/json" -Body $body).data.saved     # True
   (Invoke-RestMethod "$API/me/applications" -Headers $h).data.saved | Select-Object title
   (Invoke-RestMethod -Method Post "$API/roles/unsave" -Headers $h -ContentType "application/json" -Body $body).data.saved   # False
   ```

   Sign-in tokens last **1 hour**. If a call that worked before now returns
   401 "Sign in to continue.", log in again and rebuild `$h`.

### Troubleshooting

| Symptom | Check |
|---|---|
| 404 on `/me/applications`, `/roles/apply`, `/applicants`, … | the Pipeline workflow is imported, its paths are exactly as above, and it's published |
| 401 on every call, also `/me` | token expired (1 hour): log in again |
| 401 on Phase 4 calls but `/me` works | **Config** node in the Pipeline workflow still has the placeholder values |
| 404 `unknown_endpoint` | the Phase 4 script (Part A) wasn't run |
| 500 on every Phase 4 call | n8n **Executions** → **Run api.dispatch**: credential not selected |
