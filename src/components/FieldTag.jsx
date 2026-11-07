// Field tags are a quiet neutral grey by default. When a category filter is
// selected, the matching tag lights up in teal — the same accent as the
// selected filter chip — so the eye connects the chip to the work.
const NEUTRAL = { bg: "#EFEDE6", fg: "#6E817E" };
const ACTIVE = { bg: "#D8ECE8", fg: "#15716B" };

export default function FieldTag({ field, size = "md", active = false }) {
  const s = active ? ACTIVE : NEUTRAL;
  const pad = size === "sm" ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs";
  const weight = active ? "font-semibold" : "font-medium";
  return (
    <span
      className={`inline-flex items-center rounded-full ${weight} ${pad}`}
      style={{ backgroundColor: s.bg, color: s.fg }}
    >
      {field}
    </span>
  );
}
