# Folio — creative hiring for Thailand

A faithful replica of the **Folio** app built on Base44 — a portfolio-first
hiring marketplace that connects Thai graphic designers with recruiters.
Rebuilt here on Base44's own stack: **React + Vite + Tailwind CSS**, with
`react-router-dom` for routing and `lucide-react` for icons.

## Run it

```bash
npm install
npm run dev        # opens http://localhost:5180
npm run build      # production build into dist/
npm run preview    # preview the production build
```

## What's inside

The app has **two role experiences** that swap the whole sidebar, home screen
and primary action. Use **"Switch to recruiter / designer view"** at the bottom
of the sidebar to toggle between them.

### Designer view
| Tab | What it shows |
|---|---|
| **Discover** | Masonry-style feed of community projects with AI field tags, a "Matched for you" rail and a "Your week" stats card. Click a card for the project detail modal. |
| **My Portfolio** | Empty-state upload zone + the "Add a project" modal (title, media, brief, role, tools, creative-field chips). |
| **Find Jobs** | The five live briefs, each scored against your portfolio with a match ring, a "why" block and Apply / save. |
| **Applications** | Applied / Saved pipeline (empty state for a fresh account). |
| **My Profile** | Cover + avatar, open-for-work toggle, follower / view / appreciation stats, selected projects. |

### Recruiter view
| Tab | What it shows |
|---|---|
| **Dashboard** | Stat tiles, a "scoring against" brief selector, top-match candidate cards with match rings, and a hiring-pipeline funnel. |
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

**Match-score tiers** are colour-coded everywhere: **≥ 85 teal**, **70–84
gold/sand**, **< 70 grey**.

## Data

Seeded in `src/data/seed.js` to mirror the live preview: **6 Thai designers,
15 projects, 5 live briefs**. The logged-in user (designer + recruiter) is a
fresh account with an empty portfolio — so the designer-side empty states and
the recruiter-side screening both match the original.

## A note on imagery

The original Base44 build used AI-generated cover images. To keep this replica
self-contained (no external image host), project covers use on-palette duotone
gradient placeholders. Drop real images into `src/components/Cover.jsx` /
`seed.js` to swap them in.

## Structure

```
src/
  components/   Sidebar, Topbar, cards, modals, MatchRing, StyleBreakdown…
  context/      RoleContext — designer ⇄ recruiter + toasts
  data/seed.js  designers, projects, roles, shortlist, fields, palette
  lib/match.js  match score, tiers, coverage notes
  pages/
    designer/   Discover, MyPortfolio, FindJobs, Applications, MyProfile
    recruiter/  Dashboard, SearchTalent, Shortlists, MyRoles
```
