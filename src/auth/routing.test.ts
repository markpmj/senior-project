import { describe, expect, it } from "vitest";
import type { Me } from "../api/types.ts";
import { guardRedirect, homeFor, parseView, viewForPath } from "./routing.ts";

function account({
  designer = false,
  company = false,
  activeView = "designer",
}: { designer?: boolean; company?: boolean; activeView?: "designer" | "recruiter" } = {}): Me {
  return {
    profile: {
      id: "u1",
      email: "u1@example.com",
      displayName: "U One",
      displayNameEn: null,
      initials: "UO",
      location: null,
      languages: [],
      activeView,
      locale: "en",
    },
    designer: designer
      ? {
          headline: "Designer",
          primaryField: "branding",
          ratePerDay: null,
          openToWork: true,
          bio: null,
          aiSummary: null,
        }
      : null,
    companies: company
      ? [{ id: "c1", name: "Co", initials: "CO", location: null, website: null, memberRole: "owner" }]
      : [],
  };
}

describe("viewForPath", () => {
  it("maps recruiter pages to the recruiter view and everything else to designer", () => {
    expect(viewForPath("/dashboard")).toBe("recruiter");
    expect(viewForPath("/roles/abc")).toBe("recruiter");
    expect(viewForPath("/discover")).toBe("designer");
    expect(viewForPath("/rolesx")).toBe("designer");
  });
});

describe("homeFor", () => {
  it("sends brand-new accounts to onboarding, keeping the side they picked", () => {
    expect(homeFor(account())).toBe("/onboarding");
    expect(homeFor(account(), "recruiter")).toBe("/onboarding?as=recruiter");
  });

  it("prefers the requested view, then the last used one, then whatever exists", () => {
    const both = account({ designer: true, company: true, activeView: "recruiter" });
    expect(homeFor(both, "designer")).toBe("/discover");
    expect(homeFor(both)).toBe("/dashboard");
    expect(homeFor(account({ company: true }), "designer")).toBe("/dashboard");
  });
});

describe("guardRedirect", () => {
  it("allows pages the account can use", () => {
    expect(guardRedirect(account({ designer: true }), "/discover")).toBeNull();
    expect(guardRedirect(account({ company: true }), "/talent")).toBeNull();
  });

  it("sends accounts to onboarding for what they're missing", () => {
    expect(guardRedirect(account(), "/discover")).toBe("/onboarding");
    expect(guardRedirect(account({ designer: true }), "/dashboard")).toBe(
      "/onboarding?add=company",
    );
    expect(guardRedirect(account({ company: true }), "/profile")).toBe("/onboarding?add=designer");
  });
});

describe("parseView", () => {
  it("accepts only the two views", () => {
    expect(parseView("designer")).toBe("designer");
    expect(parseView("recruiter")).toBe("recruiter");
    expect(parseView("admin")).toBeNull();
    expect(parseView(null)).toBeNull();
  });
});
