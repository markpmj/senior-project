// Which page a signed-in user may see, and where to send them otherwise.
// Pure functions so the rules are unit-tested (routing.test.ts).

import type { Me, View } from "../api/types.ts";

export const DESIGNER_HOME = "/discover";
export const RECRUITER_HOME = "/dashboard";
export const RECRUITER_PATHS = ["/dashboard", "/talent", "/applicants", "/shortlists", "/roles"];

export function viewForPath(pathname: string): View {
  return RECRUITER_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
    ? "recruiter"
    : "designer";
}

/** Designer view needs a designer profile; recruiter view needs a company. */
export function canUse(me: Me, view: View): boolean {
  return view === "designer" ? Boolean(me.designer) : me.companies.length > 0;
}

export const homeOf = (view: View) => (view === "designer" ? DESIGNER_HOME : RECRUITER_HOME);

/** What onboarding has to add before a view can be used. */
export const onboardingFor = (view: View) =>
  `/onboarding?add=${view === "designer" ? "designer" : "company"}`;

/**
 * Landing page after log-in: the preferred view if usable, else the last used
 * one, else whichever exists, else onboarding.
 */
export function homeFor(me: Me, preferred?: View | null): string {
  const order: View[] = [];
  if (preferred) order.push(preferred);
  order.push(me.profile.activeView, "designer", "recruiter");
  const usable = order.find((view) => canUse(me, view));
  if (usable) return homeOf(usable);
  return preferred ? `/onboarding?as=${preferred}` : "/onboarding";
}

/** null when the page is allowed, otherwise where to redirect. */
export function guardRedirect(me: Me, pathname: string): string | null {
  if (!me.designer && me.companies.length === 0) return "/onboarding";
  const view = viewForPath(pathname);
  return canUse(me, view) ? null : onboardingFor(view);
}

export function parseView(value: string | null): View | null {
  return value === "designer" || value === "recruiter" ? value : null;
}
