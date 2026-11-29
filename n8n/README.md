# n8n workflows

Exported n8n workflows for the Folio backend. Credentials are **not** included.

| File | What it serves |
|---|---|
| `workflows/folio-api.json` | Phase 1 API: `GET /me`, `PATCH /me`, `POST /onboarding/designer`, `POST /onboarding/company` |
| `workflows/folio-api-portfolio.json` | Phase 2 API: `GET /feed` (public), `GET /me/projects`, `POST /projects`, `POST /projects/media`, `POST /projects/publish`, `POST /projects/delete` (project id in the body) |

Each is imported as its own workflow (they share the credential). Setup,
required credential and the API contract:
[docs/phase-1-setup.md](../docs/phase-1-setup.md) ·
[docs/phase-2-setup.md](../docs/phase-2-setup.md).

After changing a workflow in n8n, export it again (**⋯ → Download**) and replace
the file here so the repository stays the source of truth. Check the export
for pasted secrets before committing — the `Config` node should contain only the
Supabase URL and the publishable (anon) key.
