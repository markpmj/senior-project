// Response shapes of the KANSO API (docs/ARCHITECTURE.md §10).
// Both the mock backend and the n8n HTTP client return exactly these shapes,
// so pages don't care which one is active.

export type FieldName = string;

// ── Account (GET /me — docs/phase-1-setup.md Part C) ──────────────────────

export type View = "designer" | "recruiter";

export interface Profile {
  id: string;
  email: string;
  displayName: string;
  displayNameEn: string | null;
  initials: string;
  location: string | null;
  languages: string[];
  activeView: View;
  locale: "th" | "en";
}

export interface DesignerProfile {
  headline: string;
  /** field code, e.g. "packaging" */
  primaryField: string;
  ratePerDay: number | null;
  openToWork: boolean;
  bio: string | null;
  aiSummary: string | null;
}

export interface CompanyMembership {
  id: string;
  name: string;
  initials: string;
  location: string | null;
  website: string | null;
  memberRole: "owner" | "member";
}

export interface Me {
  profile: Profile;
  designer: DesignerProfile | null;
  companies: CompanyMembership[];
}

export interface UpdateMeInput {
  displayName?: string;
  displayNameEn?: string;
  location?: string;
  languages?: string[];
  activeView?: View;
  locale?: "th" | "en";
}

export interface CreateDesignerProfileInput {
  displayName?: string;
  location?: string;
  headline: string;
  primaryField: string;
  ratePerDay?: number;
}

export interface CreateCompanyInput {
  name: string;
  location?: string;
  website?: string;
}

export interface StyleSlice {
  field: FieldName;
  pct: number;
}

export interface DesignerSummary {
  id: string;
  name: string;
  nameEn: string;
  initials: string;
  title: string;
  recruiterTitle: string;
  primaryField: FieldName;
  location: string;
  rate: number;
  languages: string;
  openToWork: boolean;
  fields: FieldName[];
}

export interface ProjectSummary {
  id: string;
  title: string;
  fields: FieldName[];
  /** CSS gradient — shown when there is no cover image (demo projects). */
  cover: string;
  /** Public URL of the cover image, if one was uploaded. */
  coverImage?: string | null;
}

export interface Designer extends DesignerSummary {
  aiSummary: string;
  bio: string;
  styleBreakdown: StyleSlice[];
  projects: ProjectSummary[];
}

export interface Project extends ProjectSummary {
  designer: DesignerSummary;
  appreciations: number;
  views: number;
  role: string;
  fieldDepth: number;
  description: string;
  tools?: string[];
  linkUrl?: string | null;
}

// ── Portfolio (Phase 2 — docs/phase-2-setup.md Part C) ─────────────────────

export interface MediaItem {
  id: string;
  path: string;
  /** Public URL of the image. */
  url: string;
  width: number | null;
  height: number | null;
}

/** A project as its owner sees it (drafts included). */
export interface MyProject {
  id: string;
  title: string;
  description: string;
  role: string;
  tools: string[];
  linkUrl: string | null;
  fields: FieldName[];
  status: "draft" | "published";
  cover: string;
  coverImage: string | null;
  media: MediaItem[];
  appreciations: number;
  views: number;
  publishedAt: string | null;
  createdAt: string;
}

export interface MyPortfolio {
  projects: MyProject[];
  breakdown: StyleSlice[];
  totals: { published: number; drafts: number; views: number; appreciations: number };
}

export interface CreateProjectInput {
  title: string;
  description?: string;
  role?: string;
  tools?: string[];
  linkUrl?: string;
  /** Field labels (e.g. "Packaging"); 1–5. */
  fields: FieldName[];
}

/** A file already in storage, ready to attach to a project. */
export interface UploadedImage {
  path: string;
  width: number | null;
  height: number | null;
}

// ── Roles and matching (Phase 3 — docs/phase-3-setup.md Part C) ───────────

export type EmploymentType = "full_time" | "contract" | "freelance";
export type SalaryUnit = "month" | "day" | "project";
export type MatchTier = "strong" | "good" | "possible" | "stretch";

export interface Role {
  id: string;
  title: string;
  company: string;
  companyId?: string;
  companyInitials: string;
  location: string;
  /** Display label: "Full-time", "Contract" or "Freelance". */
  employmentType: string;
  remote: boolean;
  /** Display text, e.g. "฿45,000 – 65,000 / month". */
  salary: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryUnit?: SalaryUnit;
  fields: FieldName[];
  brief: string;
  live: boolean;
  status?: "draft" | "live" | "closed";
  publishedAt?: string | null;
}

/** A role as seen by its company: with screening counts. */
export interface MyRole extends Role {
  /** Portfolios scoring ≥ 70 ("cleared screening"). */
  screened: number;
  shortlisted: number;
  /** Applications that haven't been withdrawn (Phase 4). */
  applicants?: number;
}

// ── Pipeline (Phase 4 — docs/phase-4-setup.md Part C) ─────────────────────

export type ApplicationStatus =
  "applied" | "viewed" | "interview" | "offer" | "hired" | "rejected" | "withdrawn";

/** The statuses a recruiter can set. */
export type RecruiterStatus = "viewed" | "interview" | "offer" | "hired" | "rejected";

export interface ApplicationEvent {
  from: ApplicationStatus | null;
  to: ApplicationStatus;
  at: string;
}

export interface Application {
  id: string;
  status: ApplicationStatus;
  coverNote: string | null;
  appliedAt: string;
  updatedAt?: string;
  /** Every status change, oldest first — the designer's timeline. */
  events: ApplicationEvent[];
}

export interface CreateRoleInput {
  /** Needed only when the user belongs to more than one company. */
  companyId?: string;
  title: string;
  employmentType: EmploymentType;
  location: string;
  remote?: boolean;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryUnit?: SalaryUnit;
  /** Field labels (e.g. "Packaging"); 1–5. */
  fields: FieldName[];
  brief?: string;
}

export interface Match {
  score: number;
  tier?: MatchTier;
  explanation: string;
}

/** A role as seen by the signed-in designer. */
export interface Job extends Role {
  /** Applied and not withdrawn. */
  applied: boolean;
  saved: boolean;
  /** The designer's application to this role, withdrawn ones included. */
  application?: Application | null;
  /** null until the designer has portfolio work to match on. */
  match: Match | null;
}

export type JobFilter = "all" | "full_time" | "freelance" | "remote";

export interface Applications {
  applied: Job[];
  saved: Job[];
}

export interface Candidate {
  designer: Designer;
  score: number;
  tier?: MatchTier;
  explanation: string;
  shortlisted: boolean;
  /** Has applied to the role (Phase 4). */
  applied?: boolean;
}

/** An application as the recruiter sees it. */
export interface Applicant extends Application, Omit<Candidate, "applied"> {
  roleId: string;
}

export interface Dashboard {
  role: Role;
  stats: {
    openRoles: number;
    strongMatches: number;
    shortlisted: number;
    autoScreened: number;
    applicants?: number;
  };
  funnel: {
    sourced: number;
    cleared: number;
    shortlisted: number;
  };
  candidates: Candidate[];
}

export interface TalentQuery {
  roleId: string;
  field?: FieldName | null;
  openOnly?: boolean;
  minScore?: number;
  q?: string;
}

export interface ShortlistEntry {
  designer: Designer;
  role: Role;
  score: number;
  explanation: string;
  suggested: boolean;
  note?: string | null;
  addedAt?: string;
}

/** Every operation the UI needs from the backend. */
export interface KansoApi {
  getMe(): Promise<Me>;
  updateMe(input: UpdateMeInput): Promise<Me>;
  createDesignerProfile(input: CreateDesignerProfileInput): Promise<Me>;
  createCompany(input: CreateCompanyInput): Promise<Me>;
  getFeed(params: { field?: FieldName | null }): Promise<Project[]>;
  getMyPortfolio(): Promise<MyPortfolio>;
  createProject(input: CreateProjectInput): Promise<MyProject>;
  /** Upload to storage (not n8n): <user id>/<project id>/<random>.<ext>. */
  uploadProjectImage(projectId: string, file: File): Promise<UploadedImage>;
  addProjectMedia(
    projectId: string,
    image: UploadedImage & { isCover?: boolean },
  ): Promise<MyProject>;
  publishProject(projectId: string): Promise<MyProject>;
  /** Deletes the project and its stored images. */
  deleteProject(projectId: string): Promise<void>;
  getJobs(params: { filter: JobFilter }): Promise<Job[]>;
  getMatchedForYou(): Promise<Job[]>;
  getMyRoles(): Promise<MyRole[]>;
  /** Posts a live role; it is scored against every designer straight away. */
  createRole(input: CreateRoleInput): Promise<MyRole>;
  closeRole(roleId: string): Promise<MyRole>;
  getDashboard(roleId: string): Promise<Dashboard>;
  searchTalent(query: TalentQuery): Promise<Candidate[]>;

  // Phase 4 — designer
  getMyApplications(): Promise<Applications>;
  /** Returns the job with its new application. Applying after withdrawing reopens it. */
  applyToRole(roleId: string, note?: string): Promise<Job>;
  withdrawApplication(roleId: string): Promise<Job>;
  setRoleSaved(roleId: string, saved: boolean): Promise<Job>;
  // Phase 4 — recruiter
  getApplicants(roleId: string): Promise<Applicant[]>;
  setApplicationStatus(applicationId: string, status: RecruiterStatus): Promise<Applicant>;
  getShortlists(params: { roleId?: string | null }): Promise<ShortlistEntry[]>;
  addShortlist(params: { roleId: string; designerId: string; note?: string }): Promise<void>;
  removeShortlist(params: { roleId: string; designerId: string }): Promise<void>;
}
