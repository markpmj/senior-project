import { FIELD_STYLE } from "../lib/fields.js";

// Stacked bar + legend of how a designer's practice splits across fields.
export default function StyleBreakdown({ breakdown }) {
  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full">
        {breakdown.map((s) => (
          <div
            key={s.field}
            style={{
              width: `${s.pct}%`,
              backgroundColor: FIELD_STYLE[s.field]?.fg || "#6E817E",
            }}
          />
        ))}
      </div>
      <ul className="mt-3 space-y-2">
        {breakdown.map((s) => (
          <li key={s.field} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-body">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: FIELD_STYLE[s.field]?.fg || "#6E817E" }}
              />
              {s.field}
            </span>
            <span className="font-medium text-ink">{s.pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
