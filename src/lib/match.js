import { SEED_MATCH } from "../data/seed.js";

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

  const weights = Object.fromEntries(
    designer.styleBreakdown.map((s) => [s.field, s.pct])
  );
  const raw = role.fields.reduce((sum, f) => sum + (weights[f] || 0), 0);
  return Math.min(99, Math.round(raw));
}

// The one-line explanation shown under each candidate card.
export function coverageNote(designer, role) {
  const covered = role.fields.filter((f) => designer.fields.includes(f));
  if (covered.length === 0) {
    const [a, b] = role.fields;
    return `A stretch — none of your work is tagged ${a}${b ? ` and ${b}` : ""} yet.`;
  }
  const top = designer.styleBreakdown
    .filter((s) => role.fields.includes(s.field))
    .slice(0, 2)
    .map((s) => s.field);
  const names = top.length === 2 ? `${top[0]} and ${top[1]}` : top[0] || covered[0];
  return `${names} dominates your portfolio — ${covered.length} of ${role.fields.length} brief fields covered.`;
}

export function formatViews(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${n}`;
}
