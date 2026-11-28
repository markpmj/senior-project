// Response shapes of the Folio API (docs/ARCHITECTURE.md §10).
// Both the mock backend and the n8n HTTP client return exactly these shapes,
// so pages don't care which one is active.

export type FieldName = string;

export interface User {
  name: string;
  email: string;
  initials: string;
  location: string;
  languages: string;
  openToWork: boolean;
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
  cover: string;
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
}

export interface Role {
  id: string;
  title: string;
  company: string;
  companyInitials: string;
  location: string;
  employmentType: string;
  remote: boolean;
  salary: string;
  fields: FieldName[];
  brief: string;
  live: boolean;
}

/** A role as seen by its company: with screening counts. */
export interface MyRole extends Role {
  /** Portfolios scoring ≥ 70 ("cleared screening"). */
  screened: number;
  shortlisted: number;
}

export interface Match {
  score: number;
  explanation: string;
}

/** A role as seen by the signed-in designer. */
export interface Job extends Role {
  applied: boolean;
  saved: boolean;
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
  explanation: string;
  shortlisted: boolean;
}

export interface Dashboard {
  role: Role;
  stats: {
    openRoles: number;
    strongMatches: number;
    shortlisted: number;
    autoScreened: number;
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
}

/** Every operation the UI needs from the backend. */
export interface FolioApi {
  getMe(): Promise<User>;
  getFeed(params: { field?: FieldName | null }): Promise<Project[]>;
  getJobs(params: { filter: JobFilter }): Promise<Job[]>;
  getMatchedForYou(): Promise<Job[]>;
  getMyApplications(): Promise<Applications>;
  applyToRole(roleId: string): Promise<void>;
  setRoleSaved(roleId: string, saved: boolean): Promise<void>;
  getMyRoles(): Promise<MyRole[]>;
  getDashboard(roleId: string): Promise<Dashboard>;
  searchTalent(query: TalentQuery): Promise<Candidate[]>;
  getShortlists(params: { roleId?: string | null }): Promise<ShortlistEntry[]>;
  addShortlist(params: { roleId: string; designerId: string }): Promise<void>;
}
