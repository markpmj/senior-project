import { describe, it, expect } from "vitest";
import {
  coverageNote,
  formatSalary,
  formatViews,
  matchLabel,
  matchScore,
  matchTier,
} from "./match.js";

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

  it("explains a match like the database does, for either audience", () => {
    const designer = {
      styleBreakdown: [
        { field: "Packaging", pct: 50 },
        { field: "Branding", pct: 17 },
        { field: "Illustration", pct: 17 },
        { field: "Typography", pct: 16 },
      ],
    };
    const packaging = { fields: ["Packaging", "Branding", "Typography"] };
    const product = { fields: ["UI/UX", "Motion", "3D"] };
    expect(coverageNote(designer, packaging)).toBe(
      "Your Packaging and Branding work fits this brief — 3 of 3 brief fields covered.",
    );
    expect(coverageNote(designer, packaging, "recruiter")).toMatch(
      /^Their Packaging and Branding work/,
    );
    expect(coverageNote(designer, product)).toBe(
      "A stretch — none of your work is tagged UI/UX or Motion yet.",
    );
  });

  it("formats salaries like the database does", () => {
    expect(formatSalary(45000, 65000, "month")).toBe("฿45,000 – 65,000 / month");
    expect(formatSalary(2500, null, "day")).toBe("฿2,500 / day");
    expect(formatSalary(null, 35000, "project")).toBe("Up to ฿35,000 / project");
    expect(formatSalary(null, null)).toBe("Salary not stated");
  });

  it("formats view counts", () => {
    expect(formatViews(950)).toBe("950");
    expect(formatViews(1000)).toBe("1k");
    expect(formatViews(1300)).toBe("1.3k");
  });
});
