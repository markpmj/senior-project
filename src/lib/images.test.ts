import { describe, expect, it } from "vitest";
import { computeBreakdown } from "./breakdown.ts";
import { imagePath, imageProblem, MAX_IMAGE_BYTES } from "./images.ts";

describe("imageProblem", () => {
  const file = (type: string, size = 1000) => ({ name: "pic", type, size });

  it("accepts JPG, PNG and WebP up to 10 MB", () => {
    expect(imageProblem(file("image/jpeg"))).toBeNull();
    expect(imageProblem(file("image/png"))).toBeNull();
    expect(imageProblem(file("image/webp", MAX_IMAGE_BYTES))).toBeNull();
  });

  it("rejects other types, empty and oversized files", () => {
    expect(imageProblem(file("image/gif"))).toMatch(/JPG, PNG or WebP/);
    expect(imageProblem(file("video/mp4"))).toMatch(/JPG, PNG or WebP/);
    expect(imageProblem(file("image/png", MAX_IMAGE_BYTES + 1))).toMatch(/10 MB/);
    expect(imageProblem(file("image/png", 0))).toMatch(/empty/);
  });
});

describe("imagePath", () => {
  it("matches the path rule the database enforces", () => {
    const p = imagePath("u1", "p1", "image/jpeg");
    expect(p).toMatch(/^u1\/p1\/[A-Za-z0-9_-]{1,64}\.jpg$/);
    expect(imagePath("u1", "p1", "image/webp")).toMatch(/\.webp$/);
    expect(imagePath("u1", "p1", "image/png")).not.toBe(imagePath("u1", "p1", "image/png"));
  });
});

describe("computeBreakdown", () => {
  it("matches the database: 50 / 17 / 17 / 16 for Natwadee's projects", () => {
    const result = computeBreakdown([
      ["Packaging", "Branding"],
      ["Packaging", "Typography"],
      ["Packaging", "Illustration"],
    ]);
    expect(result[0]).toEqual({ field: "Packaging", pct: 50 });
    expect(result.map((r) => r.pct)).toEqual([50, 17, 17, 16]);
    expect(result.reduce((sum, r) => sum + r.pct, 0)).toBe(100);
  });

  it("orders ties by the taxonomy and handles empty input", () => {
    expect(computeBreakdown([["Art Direction", "Branding"]])).toEqual([
      { field: "Branding", pct: 50 },
      { field: "Art Direction", pct: 50 },
    ]);
    expect(computeBreakdown([])).toEqual([]);
  });
});
