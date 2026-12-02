# KANSO — creative hiring for Thailand

A faithful replica of the **KANSO** app built on Base44 — a portfolio-first
hiring marketplace that connects Thai graphic designers with recruiters.
Rebuilt here on Base44's own stack: **React + Vite + Tailwind CSS**, with
`react-router-dom` for routing and `lucide-react` for icons.

## Run it

Requires Node.js 20+.

```bash
npm install
npm run dev        # opens http://localhost:5180
npm run build      # production build into dist/
npm run preview    # preview the production build
```

### Quality checks

```bash
npm run lint       # ESLint
npm run typecheck  # TypeScript (new code is .ts; existing .jsx is allowed, not yet checked)
npm test           # Vitest unit + component tests
npm run check      # all of the above + build
npm run format     # Prettier (config in .prettierrc.json)
npm run check:live # live backend: Supabase Auth + the API (reads .env.local)
```

### Before you push

1. `npm run check` — code quality, unit + database tests, production build.
2. `npm run check:live` — the real Supabase project and API respond as
   expected. Add a dedicated test account (`SMOKE_TEST_EMAIL` /
   `SMOKE_TEST_PASSWORD` in `.env.local`) to also test log-in, the portfolio
   flow, roles and the pipeline. In `supabase` mode it uses no n8n executions.
3. Click through once in the browser (`npm run dev`): sign up → onboarding →
   switch view → log out → log back in.
4. `git status` — `.env.local` must not appear (it's ignored); n8n exports must
   contain no secrets.

### Backend mode

The app talks to a backend only through `src/api/`.

- **Mock mode** (default, no setup): an in-browser backend built on the seed
  data. You are always signed in as "Demo User"; everything works and resets
  on reload.
- **Live mode** (`VITE_API_MODE=supabase`): copy `.env.example` to `.env.local`
  and fill in the Supabase URL + publishable key. Every screen then talks to
  Supabase directly — Auth, Storage, and the `kanso_api` RPC in front of the
  SQL functions — so browsing uses **no n8n executions** (the n8n plan allows
  2,500 a month). n8n only runs AI and background jobs.
- **Legacy `http` mode**: the n8n API workflows of Phases 1–4, kept for
  rollback until they are deleted.

Backend setup: [docs/phase-1-setup.md](docs/phase-1-setup.md) …
[docs/phase-4-5-setup.md](docs/phase-4-5-setup.md) · Architecture:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## What's inside

The app has **two role experiences** that swap the whole sidebar, home screen
and primary action. Use **"Switch to recruiter / designer view"** at the bottom
of the sidebar to toggle between them.

### Designer view
| Tab | What it shows |
|---|---|
| **Discover** | Masonry-style feed of community projects with AI field tags, a "Matched for you" rail and a "Your week" stats card. Click a card for the project detail modal. |
| **My Portfolio** | Empty-state upload zone + the "Add a project" modal (title, media, brief, role, tools, creative-field chips). |
| **Find Jobs** | The five live briefs, each with a "why" block explaining the fit, and Apply / save. |
| **Applications** | Applied / Saved pipeline — briefs you apply to or save on Find Jobs appear here. |
| **My Profile** | Cover + avatar, open-for-work toggle, follower / view / appreciation stats, selected projects. |

### Recruiter view
| Tab | What it shows |
|---|---|
| **Dashboard** | Stat tiles, a "scoring against" brief selector, top-match candidate cards with plain-language match labels, and a hiring-pipeline funnel. |
| **Search Talent** | Portfolio-first search — filter by creative field, open-to-work and match ≥ 80%. Click a candidate for the detail modal (AI portfolio summary + style-breakdown bars). |
| **Shortlists** | Saved candidates with the brief each is up for. |
| **My Roles** | The five open briefs with screened / shortlisted counts and the "Post a role" brief builder. |

## Design system

Exact palette from the original build brief:

| Token | Hex |
|---|---|
| Transformative Teal (primary) | `#15716B` (deep `#0E524E`, wash `#E4EEEC`) |
| Cloud Dancer (background) | `#F2F0EA` |
| Ink / body / muted text | `#122422` / `#38514E` / `#6E817E` |
| Borders | `#E4E2DA` |
| Sand / clay (warm accent) | `#E7B07C` / `#C8653F` |

**Match-score tiers** are colour-coded everywhere: **≥ 85 teal** ("Strong
match"), **70–84 gold/sand** ("Good match"), **< 70 grey** ("Possible match" /
"A stretch"). Candidate cards show the label, not the number.

## Data

Seeded in `src/data/seed.js` to mirror the live preview: **6 Thai designers,
15 projects, 5 live briefs**. The logged-in user (designer + recruiter) is a
placeholder "Demo User" account with an empty portfolio — so the designer-side
empty states and the recruiter-side screening both match the original.

Only the mock backend (`src/api/mock/backend.ts`) reads the seed file; pages
and components use the hooks in `src/api/hooks.ts` (ESLint enforces this).
Screened / shortlisted counts and shortlist scores are derived, not stored, so
every screen shows the same numbers.

## A note on imagery

The original Base44 build used AI-generated cover images. To keep this replica
self-contained (no external image host), project covers use on-palette duotone
gradient placeholders. Drop real images into `src/components/Cover.jsx` /
`seed.js` to swap them in.

## Structure

```
src/
  api/          data layer: types, kanso_api RPC client, mock backend, React Query hooks
  components/   Sidebar, Topbar, cards, modals, MatchRing, StyleBreakdown…
  context/      RoleContext — designer ⇄ recruiter + toasts
  data/seed.js  demo designers, projects, roles, shortlist (read by the mock only)
  lib/          fields.js (taxonomy + colours), match.js (score, tiers, notes)
  pages/
    designer/   Discover, MyPortfolio, FindJobs, Applications, MyProfile
    recruiter/  Dashboard, SearchTalent, Shortlists, MyRoles
docs/           ARCHITECTURE.md (Supabase-first, n8n for automation) + setup guides
```
