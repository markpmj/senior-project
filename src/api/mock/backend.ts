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
  roles as seedRoles,
  shortlist as seedShortlist,
  currentUser,
  getDesigner,
  getProject,
} from "../../data/seed.js";
import { matchScore, coverageNote, formatSalary, tierOf } from "../../lib/match.js";
import { computeBreakdown } from "../../lib/breakdown.ts";
import { DEFAULT_COVER } from "../../lib/covers.ts";
import { FIELDS } from "../../lib/fields.js";
import {
  MAX_IMAGES_PER_PROJECT,
  imagePath,
  imageProblem,
  readImageSize,
} from "../../lib/images.ts";
import { ApiError } from "../apiClient.ts";
import type {
  Applicant,
  Application,
  ApplicationStatus,
  RecruiterStatus,
  Candidate,
  CreateRoleInput,
  Designer,
  DesignerSummary,
  FolioApi,
  Job,
  JobFilter,
  Match,
  Me,
  MyRole,
  Project,
  ProjectSummary,
  Role,
  ShortlistEntry,
  MyProject,
} from "../types.ts";

type SeedDesigner = (typeof designers)[number];
type SeedProject = (typeof projects)[number];
type SeedRole = (typeof seedRoles)[number];

const EMPLOYMENT_LABEL = {
  full_time: "Full-time",
  contract: "Contract",
  freelance: "Freelance",
} as const;

/** 6 designers + the signed-in user's own portfolio, as in the prototype. */
const AUTO_SCREENED = designers.length + 1;
const STRONG = 85;
const CLEARED = 70;

interface ShortlistRow {
  designerId: string;
  roleId: string;
  suggested: boolean;
  note?: string | null;
  addedAt?: string;
}

interface MockApplication extends Application {
  roleId: string;
  /** A seed designer's id, or the demo user's profile id. */
  designerId: string;
}

const RECRUITER_STATUSES: readonly RecruiterStatus[] = [
  "viewed",
  "interview",
  "offer",
  "hired",
  "rejected",
];

/** A few applications from the demo designers, so the Applicants page has content. */
function seedApplications(): MockApplication[] {
  const day = 24 * 60 * 60 * 1000;
  const at = (daysAgo: number) => new Date(Date.now() - daysAgo * day).toISOString();
  const app = (
    id: string,
    roleId: string,
    designerId: string,
    steps: ApplicationStatus[],
    coverNote: string | null,
  ): MockApplication => ({
    id,
    roleId,
    designerId,
    status: steps[steps.length - 1],
    coverNote,
    appliedAt: at(steps.length + 1),
    events: steps.map((to, i) => ({
      from: i === 0 ? null : steps[i - 1],
      to,
      at: at(steps.length + 1 - i),
    })),
  });
  return [
    app(
      "mock-app-1",
      "packaging-designer",
      "nat",
      ["applied", "viewed", "interview"],
      "Packaging is all I do — happy to share process work.",
    ),
    app("mock-app-2", "packaging-designer", "arunee", ["applied"], null),
    app(
      "mock-app-3",
      "brand-designer",
      "pavina",
      ["applied", "viewed"],
      "Systems over one-off logos is exactly how I work.",
    ),
  ];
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
  applications: [] as MockApplication[],
  nextApplicationId: 1,
  saved: new Set<string>(),
  me: demoMe(),
  /** The demo user's own projects (starts empty, like a fresh account). */
  myProjects: [] as MyProject[],
  /** Uploaded files in this browser session: storage path → object URL. */
  files: new Map<string, string>(),
  nextProjectId: 1,
  /** Every role, newest first. The demo account's company owns them all. */
  roles: [] as Role[],
  nextRoleId: 1,
};

/** Restore the in-memory state to the seed data (used by tests). */
export function resetMockStore(me: Me = demoMe()) {
  store.shortlist = seedShortlist.map((row) => ({ ...row, addedAt: new Date().toISOString() }));
  store.applications = seedApplications();
  store.nextApplicationId = 1;
  store.saved = new Set();
  store.me = me;
  for (const url of store.files.values()) revokeUrl(url);
  store.myProjects = [];
  store.files = new Map();
  store.nextProjectId = 1;
  store.roles = seedRoles.map(seedToRole);
  store.nextRoleId = 1;
}
resetMockStore();

const cloneMe = (): Me => JSON.parse(JSON.stringify(store.me));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function revokeUrl(url: string) {
  if (url.startsWith("blob:") && typeof URL.revokeObjectURL === "function")
    URL.revokeObjectURL(url);
}

function requireMyProject(projectId: string): MyProject {
  const project = store.myProjects.find((p) => p.id === projectId);
  if (!project) throw new ApiError(404, "not_found", "Project not found.");
  return project;
}

/** The demo user as shown on their own project cards in the feed. */
function myDesignerCard(): DesignerSummary {
  const { profile, designer } = store.me;
  const published = store.myProjects.filter((p) => p.status === "published");
  const breakdown = computeBreakdown(published.map((p) => p.fields));
  return {
    id: profile.id,
    name: profile.displayName,
    nameEn: profile.displayNameEn ?? profile.displayName,
    initials: profile.initials,
    title: designer?.headline ?? "Designer",
    recruiterTitle: designer?.headline ?? "Designer",
    primaryField: breakdown[0]?.field ?? "Branding",
    location: profile.location ?? "",
    rate: designer?.ratePerDay ?? 0,
    languages: profile.languages.join(" · "),
    openToWork: designer?.openToWork ?? true,
    fields: breakdown.map((b) => b.field),
  };
}

function myProjectInFeed(p: MyProject): Project {
  return {
    id: p.id,
    title: p.title,
    fields: p.fields,
    cover: p.cover,
    coverImage: p.coverImage,
    designer: myDesignerCard(),
    appreciations: p.appreciations,
    views: p.views,
    role: p.role,
    fieldDepth: 0,
    description: p.description,
    tools: p.tools,
    linkUrl: p.linkUrl,
  };
}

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

function seedToRole(r: SeedRole): Role {
  return {
    id: r.id,
    title: r.title,
    company: r.company,
    companyId: "demo-company",
    companyInitials: r.companyInitials,
    location: r.location,
    employmentType: r.employmentType,
    remote: r.remote,
    salary: r.salary,
    fields: [...r.fields],
    brief: r.brief,
    live: r.live,
    status: r.live ? "live" : "closed",
  };
}

/** The demo user's style breakdown, from their published mock projects. */
function myBreakdown() {
  return computeBreakdown(
    store.myProjects.filter((p) => p.status === "published").map((p) => p.fields),
  );
}

/** Like the server: no published work → no match. */
function myMatch(role: Role): Match | null {
  const breakdown = myBreakdown();
  if (breakdown.length === 0) return null;
  const score = matchScore({ id: store.me.profile.id, styleBreakdown: breakdown }, role);
  return {
    score,
    tier: tierOf(score),
    explanation: coverageNote({ styleBreakdown: breakdown }, role),
  };
}

function applicationOf(roleId: string, designerId: string) {
  return store.applications.find((a) => a.roleId === roleId && a.designerId === designerId);
}

/** The public part of an application (no role / designer ids). */
function publicApplication(a: MockApplication): Application {
  const { roleId: _roleId, designerId: _designerId, ...rest } = clone(a);
  return rest;
}

function toJob(r: Role): Job {
  const app = applicationOf(r.id, store.me.profile.id);
  return {
    ...clone(r),
    applied: Boolean(app && app.status !== "withdrawn"),
    saved: store.saved.has(r.id),
    application: app ? publicApplication(app) : null,
    match: myMatch(r),
  };
}

/** The demo user as a candidate, from their published mock projects. */
function myDesigner(): Designer {
  return {
    ...myDesignerCard(),
    aiSummary: "",
    bio: store.me.designer?.bio ?? "",
    styleBreakdown: myBreakdown(),
    projects: store.myProjects
      .filter((p) => p.status === "published")
      .map((p) => ({
        id: p.id,
        title: p.title,
        fields: p.fields,
        cover: p.cover,
        coverImage: p.coverImage,
      })),
  };
}

/** Seed designer or the demo user, as a candidate for a role. */
function candidateFor(designerId: string, r: Role): Candidate {
  if (designerId === store.me.profile.id) {
    const designer = myDesigner();
    const score = matchScore(designer, r);
    return {
      designer,
      score,
      tier: tierOf(score),
      explanation: coverageNote(designer, r, "recruiter"),
      shortlisted: isShortlisted(r.id, designerId),
      applied: isApplied(r.id, designerId),
    };
  }
  return toCandidate(requireDesigner(designerId), r);
}

function isApplied(roleId: string, designerId: string) {
  const app = applicationOf(roleId, designerId);
  return Boolean(app && app.status !== "withdrawn");
}

function toApplicant(a: MockApplication): Applicant {
  const { applied: _applied, ...candidate } = candidateFor(a.designerId, requireRole(a.roleId));
  return { ...publicApplication(a), ...candidate, roleId: a.roleId };
}

function requireDesignerProfile() {
  if (!store.me.designer) {
    throw new ApiError(403, "no_designer_profile", "Create a designer profile first.");
  }
}

function requireLiveRole(roleId: string): Role {
  const role = store.roles.find((r) => r.id === roleId);
  if (!role?.live) throw new ApiError(404, "not_found", "This role is no longer open.");
  return role;
}

function recordEvent(app: MockApplication, to: ApplicationStatus) {
  app.events.push({ from: app.status, to, at: new Date().toISOString() });
  app.status = to;
  app.updatedAt = new Date().toISOString();
}

/** Best match first (when there is one), otherwise newest first. */
const byMatch = (a: Job, b: Job) => (b.match?.score ?? -1) - (a.match?.score ?? -1);

// ── Lookups and derived values ────────────────────────────────────────────

function requireRole(roleId: string): Role {
  const role = store.roles.find((r) => r.id === roleId);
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

function toCandidate(d: SeedDesigner, r: Role): Candidate {
  const score = matchScore(d, r);
  return {
    designer: toDesigner(d),
    score,
    tier: tierOf(score),
    explanation: coverageNote(d, r, "recruiter"),
    shortlisted: isShortlisted(r.id, d.id),
    applied: isApplied(r.id, d.id),
  };
}

/** Closed roles are no longer matched (the server deletes their scores). */
function rankedCandidates(r: Role): Candidate[] {
  if (!r.live) return [];
  return designers.map((d) => toCandidate(d, r)).sort((a, b) => b.score - a.score);
}

function filterJobs(filter: JobFilter) {
  return store.roles.filter((r) => {
    if (!r.live) return false;
    if (filter === "full_time") return r.employmentType === "Full-time";
    if (filter === "freelance") return r.employmentType === "Freelance";
    if (filter === "remote") return r.remote;
    return true;
  });
}

function toMyRole(r: Role): MyRole {
  return {
    ...clone(r),
    screened: rankedCandidates(r).filter((c) => c.score >= CLEARED).length,
    shortlisted: shortlistCount(r.id),
    applicants: applicantCount(r.id),
  };
}

function applicantCount(roleId: string) {
  return store.applications.filter((a) => a.roleId === roleId && a.status !== "withdrawn").length;
}

/** Same rules and error codes as api.create_role. */
function validateRole(input: CreateRoleInput) {
  const bad = (code: string, message: string) => new ApiError(400, code, message);
  const companies = store.me.companies;
  if (companies.length === 0)
    throw new ApiError(403, "no_company", "Create or join a company first.");
  let company = companies[0];
  if (input.companyId) {
    const mine = companies.find((c) => c.id === input.companyId);
    if (!mine) throw new ApiError(403, "not_member", "You are not a member of that company.");
    company = mine;
  } else if (companies.length > 1) {
    throw bad("choose_company", "Choose which company is hiring.");
  }

  const title = input.title?.trim();
  if (!title || title.length > 120)
    throw bad("invalid_title", "Role title is required (max 120 characters).");
  if (!(input.employmentType in EMPLOYMENT_LABEL)) {
    throw bad("invalid_type", "Type must be full-time, contract or freelance.");
  }
  const location = input.location?.trim();
  if (!location || location.length > 80)
    throw bad("invalid_location", "Location is required (max 80 characters).");
  const { salaryMin: min = null, salaryMax: max = null } = input;
  for (const n of [min, max]) {
    if (n !== null && (!Number.isInteger(n) || n < 0))
      throw bad("invalid_salary", "Salary must be a whole number of baht.");
    if (n !== null && n > 10_000_000)
      throw bad("invalid_salary", "Salary is limited to ฿10,000,000.");
  }
  if (min !== null && max !== null && max < min)
    throw bad("invalid_salary", "The salary maximum is below the minimum.");
  const unit = input.salaryUnit ?? "month";
  if (!["month", "day", "project"].includes(unit)) {
    throw bad("invalid_salary_unit", "Salary unit must be month, day or project.");
  }
  if ((input.brief ?? "").length > 2000)
    throw bad("too_long", "The brief is limited to 2000 characters.");
  const fields = [...new Set(input.fields ?? [])];
  if (fields.length === 0) throw bad("invalid_fields", "Choose at least one creative field.");
  const unknown = fields.filter((f) => !FIELDS.includes(f));
  if (unknown.length) throw bad("invalid_fields", `Unknown creative field: ${unknown.join(", ")}`);
  if (fields.length > 5) throw bad("invalid_fields", "Choose at most five creative fields.");

  return { company, title, location, min, max, unit, fields };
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
    const mine = store.myProjects
      .filter((p) => p.status === "published" && (!field || p.fields.includes(field)))
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      .map(myProjectInFeed);
    const shown = field ? projects.filter((p) => p.fields.includes(field)) : projects;
    return respond([...mine, ...shown.map(toProject)]);
  },

  async getMyPortfolio() {
    if (!store.me.designer) {
      throw new ApiError(403, "no_designer_profile", "Create a designer profile first.");
    }
    const published = store.myProjects.filter((p) => p.status === "published");
    return respond(
      clone({
        projects: [...store.myProjects].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        breakdown: computeBreakdown(published.map((p) => p.fields)),
        totals: {
          published: published.length,
          drafts: store.myProjects.length - published.length,
          views: published.reduce((sum, p) => sum + p.views, 0),
          appreciations: published.reduce((sum, p) => sum + p.appreciations, 0),
        },
      }),
    );
  },

  async createProject(input) {
    if (!store.me.designer) {
      throw new ApiError(403, "no_designer_profile", "Create a designer profile first.");
    }
    const title = input.title?.trim();
    if (!title || title.length > 120) {
      throw new ApiError(400, "invalid_title", "Title is required (max 120 characters).");
    }
    const fields = [...new Set(input.fields ?? [])];
    if (fields.length === 0)
      throw new ApiError(400, "invalid_fields", "Tag at least one creative field.");
    if (fields.length > 5)
      throw new ApiError(400, "invalid_fields", "Tag at most five creative fields.");
    const unknown = fields.filter((f) => !FIELDS.includes(f));
    if (unknown.length) {
      throw new ApiError(400, "invalid_fields", `Unknown creative field: ${unknown.join(", ")}`);
    }
    if (input.linkUrl && !/^https?:\/\//i.test(input.linkUrl)) {
      throw new ApiError(400, "invalid_link", "Project link must start with http:// or https://.");
    }

    const project: MyProject = {
      id: `mock-project-${store.nextProjectId++}`,
      title,
      description: input.description?.trim() ?? "",
      role: input.role?.trim() ?? "",
      tools: [...new Set((input.tools ?? []).map((t) => t.trim()).filter(Boolean))].slice(0, 12),
      linkUrl: input.linkUrl?.trim() || null,
      fields: FIELDS.filter((f) => fields.includes(f)),
      status: "draft",
      cover: DEFAULT_COVER,
      coverImage: null,
      media: [],
      appreciations: 0,
      views: 0,
      publishedAt: null,
      createdAt: new Date().toISOString(),
    };
    store.myProjects.push(project);
    return respond(clone(project));
  },

  async uploadProjectImage(projectId, file) {
    requireMyProject(projectId);
    const problem = imageProblem(file);
    if (problem) throw new ApiError(400, "invalid_image", problem);
    const path = imagePath(store.me.profile.id, projectId, file.type);
    const url =
      typeof URL.createObjectURL === "function"
        ? URL.createObjectURL(file)
        : `mock-upload://${path}`;
    store.files.set(path, url);
    return { path, ...(await readImageSize(file)) };
  },

  async addProjectMedia(projectId, image) {
    const project = requireMyProject(projectId);
    const url = store.files.get(image.path);
    if (!url || !image.path.startsWith(`${store.me.profile.id}/${projectId}/`)) {
      throw new ApiError(400, "invalid_path", "Upload the image to your project folder first.");
    }
    if (project.media.length >= MAX_IMAGES_PER_PROJECT) {
      throw new ApiError(400, "too_many_images", "A project can have at most 10 images.");
    }
    if (!project.media.some((m) => m.path === image.path)) {
      project.media.push({
        id: `${projectId}-media-${project.media.length + 1}`,
        path: image.path,
        url,
        width: image.width,
        height: image.height,
      });
    }
    if (!project.coverImage || image.isCover) project.coverImage = url;
    return respond(clone(project));
  },

  async publishProject(projectId) {
    const project = requireMyProject(projectId);
    if (!project.coverImage)
      throw new ApiError(400, "needs_image", "Add at least one image before publishing.");
    if (project.fields.length === 0) {
      throw new ApiError(400, "needs_field", "Tag at least one creative field before publishing.");
    }
    project.status = "published";
    project.publishedAt ??= new Date().toISOString();
    return respond(clone(project));
  },

  async deleteProject(projectId) {
    const project = requireMyProject(projectId);
    store.myProjects = store.myProjects.filter((p) => p.id !== projectId);
    for (const m of project.media) {
      revokeUrl(m.url);
      store.files.delete(m.path);
    }
  },

  async getJobs({ filter }) {
    return respond(filterJobs(filter).map(toJob).sort(byMatch));
  },

  async getMatchedForYou() {
    return respond(filterJobs("all").map(toJob).sort(byMatch).slice(0, 3));
  },

  async getMyApplications() {
    const me = store.me.profile.id;
    const mine = store.applications
      .filter((a) => a.designerId === me)
      .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
    return respond({
      applied: mine.map((a) => toJob(requireRole(a.roleId))),
      saved: store.roles.filter((r) => store.saved.has(r.id)).map(toJob),
    });
  },

  async applyToRole(roleId, note) {
    requireDesignerProfile();
    const role = requireLiveRole(roleId);
    const coverNote = note?.trim() || null;
    if (coverNote && coverNote.length > 500) {
      throw new ApiError(400, "too_long", "Your note is limited to 500 characters.");
    }
    const existing = applicationOf(roleId, store.me.profile.id);
    if (existing && existing.status !== "withdrawn") {
      throw new ApiError(409, "already_applied", "You have already applied to this role.");
    }
    if (existing) {
      recordEvent(existing, "applied");
      existing.coverNote = coverNote;
      existing.appliedAt = new Date().toISOString();
    } else {
      const now = new Date().toISOString();
      store.applications.push({
        id: `mock-my-app-${store.nextApplicationId++}`,
        roleId,
        designerId: store.me.profile.id,
        status: "applied",
        coverNote,
        appliedAt: now,
        updatedAt: now,
        events: [{ from: null, to: "applied", at: now }],
      });
    }
    return respond(toJob(role));
  },

  async withdrawApplication(roleId) {
    const app = applicationOf(roleId, store.me.profile.id);
    if (!app) throw new ApiError(404, "not_found", "Application not found.");
    if (app.status === "hired" || app.status === "rejected") {
      throw new ApiError(409, "cannot_withdraw", "This application has already been decided.");
    }
    if (app.status !== "withdrawn") recordEvent(app, "withdrawn");
    return respond(toJob(requireRole(roleId)));
  },

  async setRoleSaved(roleId, saved) {
    if (saved) {
      requireDesignerProfile();
      requireLiveRole(roleId);
      store.saved.add(roleId);
    } else {
      requireRole(roleId);
      store.saved.delete(roleId);
    }
    return respond(toJob(requireRole(roleId)));
  },

  async getApplicants(roleId) {
    requireRole(roleId);
    const list = store.applications.filter((a) => a.roleId === roleId).map(toApplicant);
    list.sort(
      (a, b) =>
        Number(a.status === "withdrawn") - Number(b.status === "withdrawn") ||
        b.score - a.score ||
        b.appliedAt.localeCompare(a.appliedAt),
    );
    return respond(list);
  },

  async setApplicationStatus(applicationId, status) {
    const app = store.applications.find((a) => a.id === applicationId);
    if (!app) throw new ApiError(404, "not_found", "Application not found.");
    if (!RECRUITER_STATUSES.includes(status)) {
      throw new ApiError(
        400,
        "invalid_status",
        "Status must be viewed, interview, offer, hired or rejected.",
      );
    }
    if (app.status === "withdrawn") {
      throw new ApiError(409, "withdrawn", "The designer withdrew this application.");
    }
    if (app.status !== status) recordEvent(app, status);
    return respond(toApplicant(app));
  },

  async getMyRoles() {
    // Live roles first, like the server.
    const live = store.roles.filter((r) => r.live);
    const closed = store.roles.filter((r) => !r.live);
    return respond([...live, ...closed].map(toMyRole));
  },

  async createRole(input) {
    const { company, title, location, min, max, unit, fields } = validateRole(input);
    const role: Role = {
      id: `mock-role-${store.nextRoleId++}`,
      title,
      company: company.name,
      companyId: company.id,
      companyInitials: company.initials,
      location,
      employmentType: EMPLOYMENT_LABEL[input.employmentType],
      remote: Boolean(input.remote),
      salary: formatSalary(min, max, unit),
      salaryMin: min,
      salaryMax: max,
      salaryUnit: unit,
      fields: FIELDS.filter((f) => fields.includes(f)),
      brief: input.brief?.trim() ?? "",
      live: true,
      status: "live",
      publishedAt: new Date().toISOString(),
    };
    store.roles.unshift(role);
    return respond(toMyRole(role));
  },

  async closeRole(roleId) {
    const role = requireRole(roleId);
    role.live = false;
    role.status = "closed";
    return respond(toMyRole(role));
  },

  async getDashboard(roleId) {
    const role = requireRole(roleId);
    const candidates = rankedCandidates(role);
    const shortlisted = shortlistCount(role.id);
    const screened = role.live ? AUTO_SCREENED : 0;
    return respond({
      role: clone(role),
      stats: {
        openRoles: store.roles.filter((r) => r.live).length,
        strongMatches: candidates.filter((c) => c.score >= STRONG).length,
        shortlisted,
        autoScreened: screened,
        applicants: applicantCount(role.id),
      },
      funnel: {
        sourced: screened,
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
        const r = requireRole(s.roleId);
        const { designer, score, explanation } = candidateFor(s.designerId, r);
        return {
          designer,
          role: clone(r),
          score,
          explanation,
          suggested: s.suggested,
          note: s.note ?? null,
          addedAt: s.addedAt,
        };
      })
      .reverse(); // newest first
    return respond(entries);
  },

  async addShortlist({ roleId, designerId, note }) {
    requireRole(roleId);
    if (designerId !== store.me.profile.id) requireDesigner(designerId);
    const existing = store.shortlist.find(
      (s) => s.roleId === roleId && s.designerId === designerId,
    );
    if (existing) {
      if (note?.trim()) existing.note = note.trim();
    } else {
      store.shortlist.push({
        roleId,
        designerId,
        suggested: false,
        note: note?.trim() || null,
        addedAt: new Date().toISOString(),
      });
    }
  },

  async removeShortlist({ roleId, designerId }) {
    requireRole(roleId);
    store.shortlist = store.shortlist.filter(
      (s) => !(s.roleId === roleId && s.designerId === designerId),
    );
  },
};
