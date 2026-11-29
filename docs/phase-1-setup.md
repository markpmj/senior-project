# Phase 1 setup — Supabase + n8n

This guide sets up the backend for **Phase 1 (accounts)**: sign-up / log-in,
your account (`/me`), and onboarding as a designer or a company.

When you finish, send the three values in [Part E](#part-e--what-to-send-back)
and the front end will be connected to your API.

| Part | Where | Time |
|---|---|---|
| A | Supabase project + database | ~15 min |
| B | n8n credential + workflow | ~20 min |
| C | API contract (what the front end expects) | reference |
| D | Test the API before connecting | ~10 min |
| E | What to send back | — |

> **Secrets stay where they are created.** The database password, the
> Supabase `service_role` / secret key and any n8n API keys go only into
> Supabase or n8n — never into git, chat, or the front-end `.env`.

---

## Part A — Supabase

### A1. Create the project

1. Sign in at <https://supabase.com> → **New project**.
2. Name: `folio` · Region: **Southeast Asia (Singapore)** · choose a strong
   **database password** and store it in a password manager.
3. Wait until the project shows as ready.

### A2. Authentication settings

1. **Authentication → Sign In / Providers → Email**: keep it **enabled**.
   For development, turn **Confirm email** **off** (the free tier sends only a
   few emails per hour). Turn it back on before launch.
2. **Authentication → URL Configuration**:
   - Site URL: `http://localhost:5180`
   - Redirect URLs: add `http://localhost:5180/**`

### A3. Create the database objects

1. Open **SQL Editor → New query**.
2. Paste the whole file
   [`supabase/migrations/20261128000000_phase1_accounts.sql`](../supabase/migrations/20261128000000_phase1_accounts.sql)
   and click **Run**. It should finish with "Success. No rows returned".
3. Check **Table Editor**: you should see `fields` (10 rows), `profiles`,
   `designer_profiles`, `companies`, `company_members`.

What the script creates:

| Object | Purpose |
|---|---|
| `fields` | the 10 creative fields (codes like `packaging`, `ui-ux`) |
| `profiles` | one row per user — created automatically on sign-up |
| `designer_profiles` | a user's designer profile (onboarding) |
| `companies`, `company_members` | companies and who belongs to them |
| `api.dispatch(endpoint, user_id, input)` | **the only function n8n calls** — routes to the allowlisted endpoints and returns `{ status, body }` |
| role `n8n_api` | the database login n8n uses; it can run `api.dispatch` and nothing else |

The script is covered by automated tests (`npm test` runs
`supabase/tests/phase1_accounts.test.ts`).

### A4. Give n8n a database login

In the SQL Editor run, with your own strong password (different from the
project password):

```sql
alter role n8n_api with login password 'CHANGE-ME-to-a-long-random-password';
```

Don't save this query in a file that goes into git.

### A5. Collect connection details

1. Click **Connect** (top bar) → **Connection string** → choose
   **Session pooler** (works over IPv4, which n8n Cloud needs). Note:
   - **Host**, e.g. `aws-0-ap-southeast-1.pooler.supabase.com`
   - **Port**: `5432`
   - **Database**: `postgres`
   - **User**: the pooler shows `postgres.<project-ref>`; for n8n use
     **`n8n_api.<project-ref>`** (same project ref, our role name).
2. **Project Settings → API Keys** (or **Data API**): note
   - **Project URL**: `https://<project-ref>.supabase.co`
   - **Publishable key** (`sb_publishable_…`) or legacy **anon** key — this one
     is public and safe for the front end.

---

## Part B — n8n

### B1. Postgres credential

**Credentials → Create credential → Postgres**:

| Field | Value |
|---|---|
| Name | `Folio Supabase (n8n_api)` |
| Host | pooler host from A5 |
| Database | `postgres` |
| User | `n8n_api.<project-ref>` |
| Password | the password from A4 |
| Port | `5432` |
| SSL | `Require` (if you get a certificate error, also turn on **Ignore SSL issues**) |

Click **Test** / **Save** — it must connect.

### B2. The workflow

You can import the ready-made workflow **or** build your own. Either way, the
endpoints must behave as described in [Part C](#part-c--api-contract).

#### Option 1 — import (recommended)

1. **Workflows → Create → ⋯ → Import from file** →
   [`n8n/workflows/folio-api.json`](../n8n/workflows/folio-api.json).
2. Open the **Config** node and replace the placeholders:
   - `supabaseUrl` → your Project URL
   - `supabaseAnonKey` → your publishable / anon key
3. Open **Run api.dispatch** and select the credential from B1.
4. Open each of the four **webhook** nodes and confirm
   **Options → Allowed Origins (CORS)** is `http://localhost:5180`.
5. **Save**, then **Activate / Publish** the workflow.

How it works:

```
GET /me ───────────────────┐
PATCH /me ─────────────────┤   Route: sets endpoint name (constant),
POST /onboarding/designer ─┤   request body and Authorization header
POST /onboarding/company ──┘
        │
      Config ─▶ Verify token ─▶ Signed in? ──no──▶ Respond 401
                (GET /auth/v1/user)     │
                                       yes
                                        ▼
                               Run api.dispatch ──error──▶ Respond 500
                               select api.dispatch($1, $2::uuid, $3::jsonb)
                                        │
                                        ▼
                                     Respond  (status + body from the database)
```

#### Option 2 — build your own

Any structure works as long as each endpoint:

1. reads `Authorization: Bearer <token>` and verifies it with
   `GET {SUPABASE_URL}/auth/v1/user` (headers `apikey: <publishable key>` and
   the same `Authorization`) — `200` with an `id` means signed in;
2. otherwise responds **401** with the error envelope;
3. runs `select api.dispatch('<endpoint>', '<user id>'::uuid, '<body json>'::jsonb) as result`
   **using query parameters** (`$1, $2, $3`), never by pasting request values
   into the SQL text;
4. responds with HTTP status `result.status` and JSON body `result.body`.

Endpoint names for `api.dispatch`: `get_me`, `update_me`,
`create_designer_profile`, `create_company`.

### B3. Your API base URL

Use the **Production URL**, not the test URL:

```
https://<your-instance>.app.n8n.cloud/webhook/api/v1
```

`…/webhook-test/…` only works while the editor is listening — the front end must
never use it.

---

## Part C — API contract

**Base URL:** `https://<your-instance>.app.n8n.cloud/webhook/api/v1`

**Every request:** `Authorization: Bearer <Supabase access token>`; JSON in and out.

**CORS:** allow origin `http://localhost:5180`, headers `Authorization, Content-Type`,
methods `GET, POST, PATCH, OPTIONS`.

**Envelope:**

```jsonc
// success
{ "data": { … } }
// failure (with a matching HTTP status)
{ "error": { "code": "invalid_headline", "message": "Headline is required (max 120 characters)." } }
```

| Status | Meaning |
|---|---|
| 200 | OK |
| 400 | invalid input (`invalid_headline`, `invalid_field`, `invalid_rate`, `invalid_name`, `invalid_website`, `invalid_view`, `invalid_locale`, `too_long`, `invalid_body`) |
| 401 | missing / invalid / expired token (`unauthorized`) |
| 403 | not allowed (`no_designer_profile`, `no_company`) |
| 404 | `not_found`, `unknown_endpoint` |
| 409 | `already_exists` (second designer profile) |
| 500 | `server_error` |

### `GET /me`

Returns the signed-in account. Creates the profile row if it is missing.

```json
{
  "data": {
    "profile": {
      "id": "6f0c…",
      "email": "nat@example.com",
      "displayName": "ณัฐวดี ศรีสุข",
      "displayNameEn": null,
      "initials": "ณศ",
      "location": "Bangkok",
      "languages": [],
      "activeView": "designer",
      "locale": "en"
    },
    "designer": {
      "headline": "Packaging designer",
      "primaryField": "packaging",
      "ratePerDay": 3200,
      "openToWork": true,
      "bio": null,
      "aiSummary": null
    },
    "companies": [
      { "id": "1b2c…", "name": "Siam Kitchen Co.", "initials": "SK", "location": "Bangkok",
        "website": null, "memberRole": "owner" }
    ]
  }
}
```

`designer` is `null` and `companies` is `[]` for a brand-new account.

### `PATCH /me`

Body — any of: `displayName`, `displayNameEn`, `location`, `languages` (array),
`activeView` (`"designer"` | `"recruiter"`), `locale` (`"th"` | `"en"`).
Returns the same shape as `GET /me`. Switching `activeView` to a role the user
doesn't have returns **403** (`no_designer_profile` / `no_company`).

### `POST /onboarding/designer`

```json
{ "displayName": "ณัฐวดี ศรีสุข", "location": "Bangkok",
  "headline": "Packaging designer", "primaryField": "packaging", "ratePerDay": 3200 }
```

`headline` and `primaryField` are required; `primaryField` is a field **code**:
`branding`, `packaging`, `ui-ux`, `illustration`, `motion`, `editorial`, `social`,
`3d`, `typography`, `art-direction`. Returns `GET /me` shape; **409** if the user
already has a designer profile.

### `POST /onboarding/company`

```json
{ "name": "Siam Kitchen Co.", "location": "Bangkok", "website": "https://siamkitchen.example" }
```

`name` is required; `website` must start with `http://` or `https://`. The caller
becomes the company **owner**. Returns `GET /me` shape.

---

## Part D — Test the API

Run these in PowerShell (replace the values in the first block).

1. **Create a test user:** Supabase → **Authentication → Users → Add user →
   Create new user** (email + password, tick **Auto confirm**).

2. **Set variables:**

   ```powershell
   $SUPABASE_URL = "https://<project-ref>.supabase.co"
   $PUBLISHABLE  = "<publishable or anon key>"
   $API          = "https://<your-instance>.app.n8n.cloud/webhook/api/v1"
   ```

3. **Log in and get a token:**

   ```powershell
   $login = Invoke-RestMethod -Method Post "$SUPABASE_URL/auth/v1/token?grant_type=password" -Headers @{ apikey = $PUBLISHABLE } -ContentType "application/json" -Body (@{ email = "test@example.com"; password = "<test password>" } | ConvertTo-Json)
   $token = $login.access_token
   ```

4. **Call the API:**

   ```powershell
   Invoke-RestMethod "$API/me" -Headers @{ Authorization = "Bearer $token" } | ConvertTo-Json -Depth 6
   ```

   Expected: `data.profile` with your test email, `designer: null`, `companies: []`.

   ```powershell
   Invoke-RestMethod -Method Post "$API/onboarding/designer" -Headers @{ Authorization = "Bearer $token" } -ContentType "application/json" -Body (@{ headline = "Packaging designer"; primaryField = "packaging"; ratePerDay = 3200 } | ConvertTo-Json) | ConvertTo-Json -Depth 6
   ```

   Expected: the same shape with `designer` filled in. Running it a second time
   should fail with **409** `already_exists`.

5. **Without a token** this must fail with **401**:

   ```powershell
   Invoke-RestMethod "$API/me"
   ```

### Troubleshooting

| Symptom | Check |
|---|---|
| 404 from n8n | Workflow not active, or you're using `webhook-test` instead of `webhook` |
| Always 401 | Config node values; the token is from the **same** Supabase project; token not expired (1 hour) |
| 500 `server_error` | n8n **Executions** tab → open the failed run → error on **Run api.dispatch** (credential, password, or SSL setting) |
| `permission denied for function` | Run the A4 `alter role` statement; user must be `n8n_api.<project-ref>` |
| Browser shows a CORS error later | Allowed Origins on every webhook node is exactly `http://localhost:5180` |

---

## Part E — What to send back

Send these three values (all are safe to share — none is a secret):

1. **API base URL** — `https://<your-instance>.app.n8n.cloud/webhook/api/v1`
2. **Supabase Project URL** — `https://<project-ref>.supabase.co`
3. **Supabase publishable (or anon) key**

They go into `.env.local` (git-ignored) and the front end is then switched from
the mock backend to your API for the Phase 1 endpoints; everything else (feed,
jobs, dashboard…) keeps using the mock until its phase.
