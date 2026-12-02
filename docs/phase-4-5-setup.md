# Phase 4.5 setup — the direct data path

The n8n plan allows **2,500 executions a month**, and until now every API call
the website made was one execution (a single session used 15–40). Phase 4.5
moves the website's traffic off n8n: the browser now calls Supabase directly
through one database function, **`kanso_api`**, which sits in front of the same
SQL functions as before. Browsing then uses **no n8n executions**; n8n is kept
for AI and background jobs (Phase 5). Why and how: [ARCHITECTURE.md §3, §6](ARCHITECTURE.md#6-backend-design--supabase-api-n8n-automation).

Nothing changes for users, and no data moves. **Nothing needs to be sent back** —
just say when Part A is done.

| Part | Where | Time |
|---|---|---|
| A | Supabase: run the Phase 4.5 script | ~3 min |
| B | Switch the app over and test (Claude does this) | — |
| C | n8n: switch off the four API workflows | ~3 min |
| D | Rolling back, if ever needed | reference |

---

## Part A — Supabase

1. **SQL Editor → New query**.
2. Paste the whole file
   [`supabase/migrations/20261202000000_phase4_5_direct_api.sql`](../supabase/migrations/20261202000000_phase4_5_direct_api.sql)
   and click **Run** → "Success. No rows returned".
3. Check — run this in the SQL Editor:

   ```sql
   select public.kanso_api('feed', '{"limit": 1}') -> 'status';   -- 200
   select public.kanso_api('get_me') -> 'status';                 -- 401 (the editor isn't signed in as a user)
   ```

What it does:

| Change | Why |
|---|---|
| New function `public.kanso_api(endpoint, input)` | The browser's only entry point. It runs `api.dispatch` with the caller's id taken from their verified sign-in token, so every rule from Phases 1–4 applies unchanged and nothing in the input can act as another user |
| `execute` on it for `anon` and `authenticated` | Signed out, only the public feed answers; everything else returns the usual 401 |
| `execute` revoked on `make_initials`, `set_updated_at`, `handle_new_user` | Supabase exposes every public function to the browser by default; these helpers aren't API endpoints. (Sign-up and the `updated_at` triggers keep working — tested) |

`api.dispatch` and the `n8n_api` role are untouched, so the n8n workflows keep
working until you switch them off in Part C.

---

## Part B — Switch the app over (Claude)

Claude sets `VITE_API_MODE=supabase` in your `.env.local`, runs
`npm run check:live` (in this mode it never calls n8n) and tests the site in the
browser. If you run it yourself afterwards:

```powershell
npm run check:live
```

Expected: `VITE_API_MODE — supabase`, then the **API — kanso_api** section:
the feed answers signed out, `/me`, `/me/projects`, `/jobs` and
`/me/applications` return 401 signed out, a fake token gets 401, and "Only
kanso_api is exposed".

For a deployed site: set `VITE_API_MODE=supabase` and the two `VITE_SUPABASE_*`
values in the hosting provider's environment settings. No CORS setup is needed
(Supabase accepts browser calls from any origin; access is controlled by the
sign-in token and the functions themselves).

---

## Part C — n8n: switch off the API workflows

Once the site works in `supabase` mode, the four API workflows only cost
executions if something still calls them. Switch them off — **don't delete
them yet** (they're the rollback):

1. In n8n, open each of **Folio API**, **Folio API · Portfolio**,
   **Folio API · Roles** and **Folio API · Pipeline**.
2. Toggle **Active / Published** off.

Keep the **Postgres account** credential (user `n8n_api.…`): Phase 5's AI
workflows use it.

After this, n8n's Executions list should stay empty while you browse the site.

---

## Part D — Rolling back

If something is wrong with the direct path:

1. In n8n, switch the four API workflows back on.
2. Set `VITE_API_MODE=http` in `.env.local` (and `VITE_API_BASE_URL=/api/v1`,
   `N8N_API_URL=…` as before) and restart `npm run dev`.

`kanso_api` can stay in the database — nothing uses it in `http` mode. The
legacy mode and the n8n API workflows are deleted in Phase 7 (hardening).

### Troubleshooting

| Symptom | Check |
|---|---|
| `check:live`: "kanso_api not found" | Part A wasn't run, or ran with an error — run the script again |
| Every page shows "Sign in to continue." while signed in | The session expired and couldn't refresh — log out and in again; if it persists, check the browser console for a Supabase error |
| "permission denied for function kanso_api" | The `grant execute … to anon, authenticated` line didn't run — run the script again |
| n8n still shows executions while browsing | Something still runs in `http` mode — check `VITE_API_MODE` (restart `npm run dev` after changing `.env.local`), or a deployed copy still uses the old settings |
