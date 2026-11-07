import { matchTier, matchLabel } from "../lib/match.js";

// A qualitative match label (no number) — colour-coded by tier.
//   teal = strong · gold = good · grey = possible / stretch
const STYLE = {
  teal: { bg: "#E4EEEC", fg: "#15716B" },
  gold: { bg: "#F6EAD6", fg: "#B07B2E" },
  grey: { bg: "#EFEDE6", fg: "#6E817E" },
};

export default function MatchBadge({ score, size = "md" }) {
  const s = STYLE[matchTier(score)];
  const pad = size === "lg" ? "px-4 py-1.5 text-sm" : "px-3 py-1 text-xs";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold ${pad}`}
      style={{ backgroundColor: s.bg, color: s.fg }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.fg }} />
      {matchLabel(score)}
    </span>
  );
}
