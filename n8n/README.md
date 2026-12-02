# n8n workflows

Exported n8n workflows for the KANSO backend. Credentials are **not** included.

> **Since Phase 4.5 the website no longer calls these API workflows** — it talks
> to Supabase directly through the `kanso_api` RPC, so browsing uses no n8n
> executions ([docs/phase-4-5-setup.md](../docs/phase-4-5-setup.md)). The four
> workflows below are kept, switched off, for rollback (`VITE_API_MODE=http`)
> until Phase 7. n8n's job from Phase 5 on is AI and background work
> ([ARCHITECTURE.md §6.2](../docs/ARCHITECTURE.md#62-n8n-workflows)).

| File | What it serves |
|---|---|
| `workflows/folio-api.json` | Phase 1 API: `GET /me`, `PATCH /me`, `POST /onboarding/designer`, `POST /onboarding/company` |
| `workflows/folio-api-portfolio.json` | Phase 2 API: `GET /feed` (public), `GET /me/projects`, `POST /projects`, `POST /projects/media`, `POST /projects/publish`, `POST /projects/delete` (project id in the body) |
| `workflows/folio-api-roles.json` | Phase 3 API: `GET /jobs`, `GET /roles/mine`, `POST /roles`, `POST /roles/close`, `GET /dashboard`, `GET /talent` (role id in the query or body) |
| `workflows/folio-api-pipeline.json` | Phase 4 API: `GET /me/applications`, `POST /roles/apply`, `POST /roles/withdraw`, `POST /roles/save`, `POST /roles/unsave`, `GET /applicants`, `POST /applications/status`, `GET /shortlists`, `POST /shortlists`, `POST /shortlists/remove` |

Each is imported as its own workflow (they share the credential). Setup,
required credential and the API contract:
[docs/phase-1-setup.md](../docs/phase-1-setup.md) ·
[docs/phase-2-setup.md](../docs/phase-2-setup.md) ·
[docs/phase-3-setup.md](../docs/phase-3-setup.md) ·
[docs/phase-4-setup.md](../docs/phase-4-setup.md).

After changing a workflow in n8n, export it again (**⋯ → Download**) and replace
the file here so the repository stays the source of truth. Check the export
for pasted secrets before committing — the `Config` node should contain only the
Supabase URL and the publishable (anon) key.
