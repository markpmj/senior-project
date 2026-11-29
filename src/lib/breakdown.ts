// Style breakdown: each field's share of a designer's published field tags,
// rounded with largest remainders so the result always adds up to 100.
// Mirrors matching.recompute_breakdown in the database; the mock backend uses
// it so both show the same numbers.

import { FIELDS } from "./fields.js";

export interface BreakdownSlice {
  field: string;
  pct: number;
}

const order = (field: string) => {
  const i = FIELDS.indexOf(field);
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
};

/** @param projectFields one list of field labels per published project */
export function computeBreakdown(projectFields: string[][]): BreakdownSlice[] {
  const counts = new Map<string, number>();
  for (const fields of projectFields) {
    for (const field of new Set(fields)) counts.set(field, (counts.get(field) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (total === 0) return [];

  const shares = [...counts].map(([field, n]) => {
    const exact = (n * 100) / total;
    return { field, exact, base: Math.floor(exact) };
  });
  let leftover = 100 - shares.reduce((sum, s) => sum + s.base, 0);

  const byRemainder = [...shares].sort(
    (a, b) =>
      b.exact - b.base - (a.exact - a.base) || b.exact - a.exact || a.field.localeCompare(b.field),
  );
  const bonus = new Set<string>();
  for (const s of byRemainder) {
    if (leftover <= 0) break;
    bonus.add(s.field);
    leftover -= 1;
  }

  return shares
    .map((s) => ({ field: s.field, pct: s.base + (bonus.has(s.field) ? 1 : 0) }))
    .sort((a, b) => b.pct - a.pct || order(a.field) - order(b.field));
}
