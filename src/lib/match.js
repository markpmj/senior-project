import { SEED_MATCH } from "../data/seed.js";
import { FIELDS } from "./fields.js";

// Match-score tiers — colour-coded consistently everywhere.
//   >= 85  → teal   (strong)
//   70–84  → gold / sand (good)
//   < 70   → grey   (stretch)
export function matchTier(score) {
  if (score >= 85) return "teal";
  if (score >= 70) return "gold";
  return "grey";
}

export const TIER_COLOR = {
  teal: "#15716B",
  gold: "#E7B07C",
  grey: "#B7BEBC",
};

export function matchLabel(score) {
  if (score >= 85) return "Strong match";
  if (score >= 70) return "Good match";
  if (score >= 40) return "Possible match";
  return "A stretch";
}

// Compute how a designer scores against a role. If we captured the real
// number for this pair, use it; otherwise derive from the overlap of the
// designer's style breakdown with the brief's required fields.
export function matchScore(designer, role) {
  const seeded = SEED_MATCH[role.id]?.[designer.id];
  if (typeof seeded === "number") return seeded;

  const weights = Object.fromEntries(designer.styleBreakdown.map((s) => [s.field, s.pct]));
  const raw = role.fields.reduce((sum, f) => sum + (weights[f] || 0), 0);
  return Math.min(99, Math.round(raw));
}

const byTaxonomy = (a, b) => FIELDS.indexOf(a) - FIELDS.indexOf(b);

// The one-line "why" under a match, for the designer ("your") or a recruiter
// ("their"). Same wording as matching.explain() in the Phase 3 migration.
export function coverageNote(designer, role, audience = "designer") {
  const whose = audience === "designer" ? "your" : "their";
  const covered = designer.styleBreakdown.filter((s) => s.pct > 0 && role.fields.includes(s.field));
  if (covered.length === 0) {
    const first = [...role.fields].sort(byTaxonomy).slice(0, 2);
    return `A stretch — none of ${whose} work is tagged ${first.join(" or ")} yet.`;
  }
  const top = [...covered]
    .sort((a, b) => b.pct - a.pct || byTaxonomy(a.field, b.field))
    .slice(0, 2)
    .map((s) => s.field);
  const Whose = whose[0].toUpperCase() + whose.slice(1);
  return `${Whose} ${top.join(" and ")} work fits this brief — ${covered.length} of ${role.fields.length} brief fields covered.`;
}

export function tierOf(score) {
  if (score >= 85) return "strong";
  if (score >= 70) return "good";
  if (score >= 40) return "possible";
  return "stretch";
}

// "฿45,000 – 65,000 / month" — same format as api._salary_text() in the database.
export function formatSalary(min, max, unit = "month") {
  const baht = (n) => `฿${n.toLocaleString("en-US")}`;
  if (min == null && max == null) return "Salary not stated";
  if (min == null) return `Up to ${baht(max)} / ${unit}`;
  if (max == null || max === min) return `${baht(min)} / ${unit}`;
  return `${baht(min)} – ${max.toLocaleString("en-US")} / ${unit}`;
}

export function formatViews(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${n}`;
}
