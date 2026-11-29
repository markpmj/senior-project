// In-browser stand-in for the n8n backend, built on src/data/seed.js.
//
// It implements the same FolioApi contract the n8n endpoints will, including
// derived values (screened / shortlisted counts, live match scores), so the UI
// can be built against the real shapes before the backend exists.
// Mutations (apply, save, shortlist, account) live in memory and reset on reload.
// In VITE_API_MODE=http the account operations go to n8n instead (index.ts).

import {
  designers,
  projects,
  roles,
  shortlist as seedShortlist,
  matchedForYou as seedMatchedForYou,
  currentUser,
  getDesigner,
  getProject,
  getRole,
} from "../../data/seed.js";
import { matchScore, coverageNote } from "../../lib/match.js";
import { ApiError } from "../apiClient.ts";
import type {
  Candidate,
  Designer,
  DesignerSummary,
  FolioApi,
  Job,
  JobFilter,
  Me,
  MyRole,
  Project,
  ProjectSummary,
  Role,
  ShortlistEntry,
} from "../types.ts";

type SeedDesigner = (typeof designers)[number];
type SeedProject = (typeof projects)[number];
type SeedRole = (typeof roles)[number];

/** 6 designers + the signed-in user's own portfolio, as in the prototype. */
const AUTO_SCREENED = designers.length + 1;
const STRONG = 85;
const CLEARED = 70;

interface ShortlistRow {
  designerId: string;
  roleId: string;
  suggested: boolean;
}

/** The demo account: both a designer profile and a company, so both views work. */
function demoMe(): Me {
  return {
    profile: {
      id: "demo-user",
      email: currentUser.email,
      displayName: currentUser.name,
      displayNameEn: currentUser.name,
      initials: currentUser.initials,
      location: currentUser.location,
      languages: currentUser.languages.split("·").map((s) => s.trim()),
      activeView: "designer",
      locale: "en",
    },
    designer: {
      headline: "Graphic designer",
      primaryField: "branding",
      ratePerDay: null,
      openToWork: currentUser.openToWork,
      bio: null,
      aiSummary: null,
    },
    companies: [
      {
        id: "demo-company",
        name: "Demo Studio",
        initials: "DS",
        location: "Bangkok",
        website: null,
        memberRole: "owner",
      },
    ],
  };
}

const store = {
  shortlist: [] as ShortlistRow[],
  applied: new Set<string>(),
  saved: new Set<string>(),
  me: demoMe(),
};

/** Restore the in-memory state to the seed data (used by tests). */
export function resetMockStore(me: Me = demoMe()) {
  store.shortlist = seedShortlist.map((row) => ({ ...row }));
  store.applied = new Set();
  store.saved = new Set();
  store.me = me;
}
resetMockStore();

const cloneMe = (): Me => JSON.parse(JSON.stringify(store.me));

// ── Mapping seed records to API shapes ─────────────────────────────────────

function toDesignerSummary(d: SeedDesigner): DesignerSummary {
  return {
    id: d.id,
    name: d.name,
    nameEn: d.nameEn,
    initials: d.initials,
    title: d.title,
    recruiterTitle: d.recruiterTitle,
    primaryField: d.primaryField,
    location: d.location,
    rate: d.rate,
    languages: d.languages,
    openToWork: d.openToWork,
    fields: [...d.fields],
  };
}

function toProjectSummary(p: SeedProject): ProjectSummary {
  return { id: p.id, title: p.title, fields: [...p.fields], cover: p.cover };
}

function toDesigner(d: SeedDesigner): Designer {
  return {
    ...toDesignerSummary(d),
    aiSummary: d.aiSummary,
    bio: d.bio,
    styleBreakdown: d.styleBreakdown.map((s) => ({ ...s })),
    projects: d.projectIds
      .map((id) => getProject(id))
      .filter((p): p is SeedProject => Boolean(p))
      .map(toProjectSummary),
  };
}

function toProject(p: SeedProject): Project {
  return {
    ...toProjectSummary(p),
    designer: toDesignerSummary(requireDesigner(p.designerId)),
    appreciations: p.appreciations,
    views: p.views,
    role: p.role,
    fieldDepth: p.fieldDepth,
    description: p.description,
  };
}

function toRole(r: SeedRole): Role {
  return {
    id: r.id,
    title: r.title,
    company: r.company,
    companyInitials: r.companyInitials,
    location: r.location,
    employmentType: r.employmentType,
    remote: r.remote,
    salary: r.salary,
    fields: [...r.fields],
    brief: r.brief,
    live: r.live,
  };
}

function toJob(r: SeedRole): Job {
  return {
    ...toRole(r),
    applied: store.applied.has(r.id),
    saved: store.saved.has(r.id),
    // The demo account has no portfolio yet, so there is nothing to match on.
    match: null,
  };
}

// ── Lookups and derived values ────────────────────────────────────────────

function requireRole(roleId: string): SeedRole {
  const role = getRole(roleId);
  if (!role) throw new ApiError(404, "not_found", `Role "${roleId}" not found.`);
  return role;
}

function requireDesigner(designerId: string): SeedDesigner {
  const designer = getDesigner(designerId);
  if (!designer) throw new ApiError(404, "not_found", `Designer "${designerId}" not found.`);
  return designer;
}

function isShortlisted(roleId: string, designerId: string) {
  return store.shortlist.some((s) => s.roleId === roleId && s.designerId === designerId);
}

function shortlistCount(roleId: string) {
  return store.shortlist.filter((s) => s.roleId === roleId).length;
}

function toCandidate(d: SeedDesigner, r: SeedRole): Candidate {
  return {
    designer: toDesigner(d),
    score: matchScore(d, r),
    explanation: coverageNote(d, r),
    shortlisted: isShortlisted(r.id, d.id),
  };
}

function rankedCandidates(r: SeedRole): Candidate[] {
  return designers.map((d) => toCandidate(d, r)).sort((a, b) => b.score - a.score);
}

function filterJobs(filter: JobFilter) {
  return roles.filter((r) => {
    if (filter === "full_time") return r.employmentType === "Full-time";
    if (filter === "freelance") return r.employmentType === "Freelance";
    if (filter === "remote") return r.remote;
    return true;
  });
}

const respond = <T>(value: T): Promise<T> => Promise.resolve(value);

/** Same rule as public.make_initials in the database: first letters of two words. */
function initialsOf(name: string) {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "?";
}

// ── The API ───────────────────────────────────────────────────────────────

export const mockApi: FolioApi = {
  async getMe() {
    return respond(cloneMe());
  },

  async updateMe(input) {
    const { profile } = store.me;
    if (input.activeView === "designer" && !store.me.designer) {
      throw new ApiError(403, "no_designer_profile", "Create a designer profile first.");
    }
    if (input.activeView === "recruiter" && store.me.companies.length === 0) {
      throw new ApiError(403, "no_company", "Create or join a company first.");
    }
    if (input.displayName) {
      profile.displayName = input.displayName;
      profile.initials = initialsOf(input.displayName);
    }
    if (input.displayNameEn !== undefined) profile.displayNameEn = input.displayNameEn || null;
    if (input.location !== undefined) profile.location = input.location || null;
    if (input.languages) profile.languages = input.languages;
    if (input.activeView) profile.activeView = input.activeView;
    if (input.locale) profile.locale = input.locale;
    return respond(cloneMe());
  },

  async createDesignerProfile(input) {
    if (store.me.designer) {
      throw new ApiError(409, "already_exists", "You already have a designer profile.");
    }
    if (!input.headline?.trim()) {
      throw new ApiError(400, "invalid_headline", "Headline is required (max 120 characters).");
    }
    if (!input.primaryField) {
      throw new ApiError(400, "invalid_field", "Choose a primary creative field.");
    }
    if (input.displayName) {
      store.me.profile.displayName = input.displayName;
      store.me.profile.initials = initialsOf(input.displayName);
    }
    if (input.location) store.me.profile.location = input.location;
    store.me.designer = {
      headline: input.headline.trim(),
      primaryField: input.primaryField,
      ratePerDay: input.ratePerDay ?? null,
      openToWork: true,
      bio: null,
      aiSummary: null,
    };
    store.me.profile.activeView = "designer";
    return respond(cloneMe());
  },

  async createCompany(input) {
    if (!input.name?.trim()) {
      throw new ApiError(400, "invalid_name", "Company name is required (max 120 characters).");
    }
    store.me.companies.push({
      id: `company-${store.me.companies.length + 1}`,
      name: input.name.trim(),
      initials: initialsOf(input.name),
      location: input.location ?? null,
      website: input.website ?? null,
      memberRole: "owner",
    });
    store.me.profile.activeView = "recruiter";
    return respond(cloneMe());
  },

  async getFeed({ field }) {
    const shown = field ? projects.filter((p) => p.fields.includes(field)) : projects;
    return respond(shown.map(toProject));
  },

  async getJobs({ filter }) {
    return respond(filterJobs(filter).map(toJob));
  },

  async getMatchedForYou() {
    return respond(seedMatchedForYou.map(({ roleId }) => toJob(requireRole(roleId))));
  },

  async getMyApplications() {
    return respond({
      applied: roles.filter((r) => store.applied.has(r.id)).map(toJob),
      saved: roles.filter((r) => store.saved.has(r.id)).map(toJob),
    });
  },

  async applyToRole(roleId) {
    requireRole(roleId);
    if (store.applied.has(roleId)) {
      throw new ApiError(409, "already_applied", "You have already applied to this role.");
    }
    store.applied.add(roleId);
  },

  async setRoleSaved(roleId, saved) {
    requireRole(roleId);
    if (saved) store.saved.add(roleId);
    else store.saved.delete(roleId);
  },

  async getMyRoles() {
    const mine: MyRole[] = roles.map((r) => ({
      ...toRole(r),
      screened: rankedCandidates(r).filter((c) => c.score >= CLEARED).length,
      shortlisted: shortlistCount(r.id),
    }));
    return respond(mine);
  },

  async getDashboard(roleId) {
    const role = requireRole(roleId);
    const candidates = rankedCandidates(role);
    const shortlisted = shortlistCount(role.id);
    return respond({
      role: toRole(role),
      stats: {
        openRoles: roles.length,
        strongMatches: candidates.filter((c) => c.score >= STRONG).length,
        shortlisted,
        autoScreened: AUTO_SCREENED,
      },
      funnel: {
        sourced: AUTO_SCREENED,
        cleared: candidates.filter((c) => c.score >= CLEARED).length,
        shortlisted,
      },
      candidates,
    });
  },

  async searchTalent({ roleId, field, openOnly, minScore, q }) {
    const needle = q?.trim().toLowerCase();
    const results = rankedCandidates(requireRole(roleId)).filter(({ designer: d, score }) => {
      if (field && !d.fields.includes(field)) return false;
      if (openOnly && !d.openToWork) return false;
      if (minScore !== undefined && score < minScore) return false;
      if (needle) {
        const hay = `${d.name} ${d.nameEn} ${d.recruiterTitle} ${d.fields.join(" ")}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    return respond(results);
  },

  async getShortlists({ roleId }) {
    const entries: ShortlistEntry[] = store.shortlist
      .filter((s) => !roleId || s.roleId === roleId)
      .map((s) => {
        const d = requireDesigner(s.designerId);
        const r = requireRole(s.roleId);
        return {
          designer: toDesigner(d),
          role: toRole(r),
          score: matchScore(d, r),
          explanation: coverageNote(d, r),
          suggested: s.suggested,
        };
      });
    return respond(entries);
  },

  async addShortlist({ roleId, designerId }) {
    requireRole(roleId);
    requireDesigner(designerId);
    if (!isShortlisted(roleId, designerId)) {
      store.shortlist.push({ roleId, designerId, suggested: false });
    }
  },
};
