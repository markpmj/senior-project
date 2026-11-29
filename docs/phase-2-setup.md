# Phase 2 setup — portfolios (projects + images)

Phase 2 adds projects, image uploads, the style breakdown and the Discover feed.
It builds on [Phase 1](phase-1-setup.md) — same Supabase project, same n8n
credential, same API base URL. **Nothing new needs to be sent back**; just say
when it's live.

| Part | Where | Time |
|---|---|---|
| A | Supabase: run the Phase 2 script (+ optional demo accounts) | ~10 min |
| B | n8n: import the second workflow | ~10 min |
| C | API contract and how uploads work | reference |
| D | Test | ~10 min |
| E | Removing the demo accounts later | — |

---

## Part A — Supabase

### A1. Run the Phase 2 script

1. **SQL Editor → New query**.
2. Paste the whole file
   [`supabase/migrations/20261129000000_phase2_portfolio.sql`](../supabase/migrations/20261129000000_phase2_portfolio.sql)
   and click **Run** → "Success. No rows returned".
3. Check:
   - **Table Editor**: new tables `projects`, `project_media`, `project_fields`,
     `designer_field_breakdown`.
   - **Storage**: a bucket **`project-media`** marked **Public**, with a
     10 MB file limit and image types JPG / PNG / WebP (bucket settings).

What it adds:

| Object | Purpose |
|---|---|
| `projects` | a designer's projects (`draft` → `published`) |
| `project_media` | images per project (max 10); the first is the cover |
| `project_fields` | creative-field tags per project (1–5) |
| `designer_field_breakdown` | the "style breakdown" — recalculated on publish / delete, always adds up to 100 % |
| bucket `project-media` | public images; **each user can only upload into their own folder** `<user id>/…` (storage policies) |
| new `api.dispatch` endpoints | `feed` (public), `my_projects`, `create_project`, `add_project_media`, `publish_project`, `delete_project` |

It replaces `api.dispatch` with a version that still includes every Phase 1
endpoint, so the Phase 1 workflow keeps working unchanged.

### A2. (Recommended) Load the demo accounts

So Discover isn't empty for demos and presentations:

1. **SQL Editor → New query**, paste
   [`supabase/seed/demo_accounts.sql`](../supabase/seed/demo_accounts.sql),
   **Run**.
2. Check: `select count(*) from projects;` → **15**.

This creates 6 demo designers (emails `demo.*@folio.example`, **no password —
nobody can log in as them**) and their 15 published projects, flagged
`profiles.is_demo = true`. Running it twice is harmless. Removal: [Part E](#part-e--removing-the-demo-accounts).

---

## Part B — n8n

Import it as a **second** workflow — keep "Folio API" (Phase 1) as it is.

1. **Workflows → Create → ⋯ → Import from file** →
   [`n8n/workflows/folio-api-portfolio.json`](../n8n/workflows/folio-api-portfolio.json).
2. **Config** node: same two values as in Phase 1 (`supabaseUrl`,
   `supabaseAnonKey`).
3. **Run api.dispatch** node: select the Postgres credential you made in Phase 1
   (user `n8n_api.<project ref>`; n8n may have named it **Postgres account**).
4. On each of the six webhook nodes, check **Options → Allowed Origins (CORS)**
   is `http://localhost:5180`.
5. **Save**, then **Activate / Publish**.

The six endpoints:

| Webhook | Calls | Signed in? |
|---|---|---|
| `GET api/v1/feed` | `feed` | not required (public) |
| `GET api/v1/me/projects` | `my_projects` | yes |
| `POST api/v1/projects` | `create_project` | yes |
| `POST api/v1/projects/media` | `add_project_media` | yes |
| `POST api/v1/projects/publish` | `publish_project` | yes |
| `POST api/v1/projects/delete` | `delete_project` | yes |

Same shape as Phase 1 (Route → Config → Verify token → `api.dispatch` →
Respond), with two differences:

- **Allowed?** lets the request through when the token is valid **or** the route
  is public (`public: true` on *Route: feed*). Signed-out feed requests reach the
  database with an empty user id.
- The query is `select api.dispatch($1, nullif($2, '')::uuid, $3::jsonb)` so an
  empty user id becomes `null`.

**No ids in webhook paths.** The project id is sent in the JSON body
(`projectId`), and every path is fixed. If an n8n webhook path contains a route
parameter (`:id`), n8n puts the webhook's internal UUID in front of it
(`/webhook/<uuid>/api/v1/projects/:id/…`), so the clean URL returns 404. That's
also why delete is `POST /projects/delete` and not `DELETE /projects/:id`.

### Updating from an earlier import

If you imported this workflow before the paths changed (it has nodes named
`POST /projects/:id/media`), **delete that workflow** and import the file again,
then repeat steps 2–5. Deleting it first matters: two active workflows can't
share a path, so the old one would block `POST /projects`.

---

## Part C — API contract

Base URL and envelope as in Phase 1 (`{ "data": … }` / `{ "error": { code, message } }`).

### How an upload works

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as n8n
    participant S as Supabase Storage
    B->>N: POST /projects {title, fields, …}
    N-->>B: 201 project (draft) with id
    B->>S: upload file to project-media/<user id>/<project id>/<random>.jpg (user's own token)
    B->>N: POST /projects/media {projectId, path, width, height}
    N-->>B: project (first image = cover)
    B->>N: POST /projects/publish {projectId}
    N-->>B: project (published)
```

The browser uploads with the signed-in user's token; Storage only accepts files
inside the user's own folder, and `add_project_media` only accepts paths of the
form `<user id>/<project id>/<name>.jpg|jpeg|png|webp`.

### `GET /feed` (public)

Query: `field` (label like `Packaging` or code like `packaging`), `limit`
(1–60, default 30), `cursor` (the `nextCursor` of the previous page, as JSON).

```json
{
  "data": {
    "items": [
      {
        "id": "…", "title": "Mango Chili — packaging system", "description": "…",
        "role": "Art direction & design", "tools": [], "linkUrl": null,
        "fields": ["Branding", "Packaging"],
        "coverPath": null,
        "coverStyle": "linear-gradient(135deg,#E7B07C 0%,#C8653F 100%)",
        "appreciations": 96, "views": 1300, "fieldDepth": 74,
        "publishedAt": "2026-11-29T03:00:00Z",
        "designer": {
          "id": "…", "name": "ณัฐวดี ศรีสุข", "nameEn": "Natwadee Srisuk", "initials": "ณศ",
          "title": "Graphic designer · Packaging", "recruiterTitle": "Graphic designer · Packaging",
          "primaryField": "Packaging", "location": "Bangkok", "rate": 3200,
          "languages": "Thai · English", "openToWork": true,
          "fields": ["Packaging", "Branding", "Typography", "Illustration"]
        }
      }
    ],
    "nextCursor": { "publishedAt": "…", "id": "…" }
  }
}
```

`coverPath` is a path in the `project-media` bucket (public URL:
`{SUPABASE_URL}/storage/v1/object/public/project-media/{coverPath}`); demo
projects have only `coverStyle` (a CSS gradient).

### `GET /me/projects`

The signed-in designer's projects, **including drafts**, plus the style
breakdown and totals. **403** `no_designer_profile` without a designer profile.

```json
{
  "data": {
    "projects": [
      { "id": "…", "title": "…", "description": "…", "role": "…", "tools": ["Figma"],
        "linkUrl": null, "fields": ["Packaging"], "status": "draft",
        "coverPath": "<user>/<project>/a1b2.jpg", "coverStyle": null,
        "media": [{ "id": "…", "path": "<user>/<project>/a1b2.jpg", "width": 1600, "height": 1200 }],
        "appreciations": 0, "views": 0, "publishedAt": null, "createdAt": "…" }
    ],
    "breakdown": [{ "field": "Packaging", "pct": 50 }, { "field": "Branding", "pct": 50 }],
    "totals": { "published": 1, "drafts": 1, "views": 0, "appreciations": 0 }
  }
}
```

### `POST /projects`

```json
{ "title": "Mango Chili — packaging system", "description": "The brief…",
  "role": "Art direction", "tools": ["Illustrator", "Figma"],
  "linkUrl": "https://…", "fields": ["Packaging", "Branding"] }
```

→ **201** with the project (`status: "draft"`). `title` and 1–5 `fields`
(labels or codes) are required; at most 12 tools.

### `POST /projects/media`

```json
{ "projectId": "…", "path": "<user id>/<project id>/<name>.jpg", "width": 1600, "height": 1200, "isCover": false }
```

→ the project. The first image becomes the cover; `isCover: true` makes this one
the cover. **400** `invalid_path` (not your folder / not an image),
`too_many_images` (max 10); **404** if the project isn't yours (or `projectId`
is missing).

### `POST /projects/publish`

```json
{ "projectId": "…" }
```

→ the project with `status: "published"`. **400** `needs_image` / `needs_field`.
Recalculates the style breakdown.

### `POST /projects/delete`

```json
{ "projectId": "…" }
```

→ `{ "deleted": "<id>", "mediaPaths": ["…"] }`. The front end then deletes those
files from Storage (users may delete inside their own folder only).

---

## Part D — Test

1. **Anonymous feed** (no token needed):

   ```powershell
   $API = "https://<your-instance>.app.n8n.cloud/webhook/api/v1"
   (Invoke-RestMethod "$API/feed?limit=3").data.items | Select-Object title, @{n='designer';e={$_.designer.nameEn}}
   ```

   Expected: three demo projects (if you loaded A2), newest first.

2. **Signed in** — log in as your test user as in Phase 1 Part D (`$token`), then:

   ```powershell
   $h = @{ Authorization = "Bearer $token" }
   (Invoke-RestMethod "$API/me/projects" -Headers $h).data.totals
   $p = (Invoke-RestMethod -Method Post "$API/projects" -Headers $h -ContentType "application/json" -Body (@{ title = "Test project"; fields = @("Packaging") } | ConvertTo-Json)).data
   $p.status          # draft
   $body = @{ projectId = $p.id } | ConvertTo-Json
   Invoke-RestMethod -Method Post "$API/projects/publish" -Headers $h -ContentType "application/json" -Body $body   # 400 needs_image (expected)
   Invoke-RestMethod -Method Post "$API/projects/delete" -Headers $h -ContentType "application/json" -Body $body    # cleans up
   ```

   Sign-in tokens last **1 hour**. If a call that worked before now returns
   401 "Sign in to continue.", log in again and rebuild `$h`.

3. **Full upload flow** — `npm run check:live` now creates a draft, uploads a
   tiny test image, publishes it, checks the feed, then deletes everything again.

### Troubleshooting

| Symptom | Check |
|---|---|
| 404 on `/projects/media`, `/publish` or `/delete` (500 "Internal Server Error" through the dev server) | an older import with `:id` paths is still active: delete it and re-import (Part B) |
| 401 on every signed-in call, also `/me` | token expired (1 hour): log in again |
| 401 on portfolio calls but `/me` works | **Config** node in this workflow still has the placeholder values |
| `/feed` returns 401 | *Route: feed* has `public` = **true**; **Allowed?** uses the expression from the import |
| 500 on every portfolio call | n8n Executions → **Run api.dispatch** error (credential not selected?) |
| Upload fails: "new row violates row-level security policy" | the file path must start with the signed-in user's id |
| Upload fails: "mime type not supported" / "too large" | only JPG / PNG / WebP up to 10 MB |
| Discover is empty | demo accounts not loaded (A2) and nothing published yet |

---

## Part E — Removing the demo accounts

When you no longer want demo content (e.g. before launch), run in the SQL Editor:

```sql
delete from auth.users where id in (select id from public.profiles where is_demo);
```

This removes the 6 demo designers and, by cascade, their profiles, projects and
breakdowns. Real accounts are untouched.

If you also loaded the Phase 3 demo roles, remove the demo companies first —
see [Phase 3 Part E](phase-3-setup.md#part-e--removing-the-demo-roles).
