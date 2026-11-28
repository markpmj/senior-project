import { describe, it, expect } from "vitest";
import { matchTier, matchLabel, matchScore, formatViews } from "./match.js";

describe("match helpers", () => {
  it("maps scores to colour tiers at the documented boundaries", () => {
    expect(matchTier(85)).toBe("teal");
    expect(matchTier(84)).toBe("gold");
    expect(matchTier(70)).toBe("gold");
    expect(matchTier(69)).toBe("grey");
  });

  it("maps scores to plain-language labels", () => {
    expect(matchLabel(90)).toBe("Strong match");
    expect(matchLabel(75)).toBe("Good match");
    expect(matchLabel(40)).toBe("Possible match");
    expect(matchLabel(39)).toBe("A stretch");
  });

  it("sums the designer's breakdown over the brief's fields, capped at 99", () => {
    const designer = {
      id: "x",
      styleBreakdown: [
        { field: "UI/UX", pct: 60 },
        { field: "Motion", pct: 40 },
      ],
    };
    expect(matchScore(designer, { id: "r", fields: ["UI/UX"] })).toBe(60);
    expect(matchScore(designer, { id: "r", fields: ["UI/UX", "Motion"] })).toBe(99);
    expect(matchScore(designer, { id: "r", fields: ["Branding"] })).toBe(0);
  });

  it("formats view counts", () => {
    expect(formatViews(950)).toBe("950");
    expect(formatViews(1000)).toBe("1k");
    expect(formatViews(1300)).toBe("1.3k");
  });
});
