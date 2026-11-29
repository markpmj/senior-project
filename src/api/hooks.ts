// TanStack Query hooks — the only way pages and components get server data.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/auth-context.ts";
import { api } from "./index.ts";
import type {
  CreateCompanyInput,
  CreateDesignerProfileInput,
  CreateProjectInput,
  CreateRoleInput,
  FieldName,
  JobFilter,
  Me,
  MyProject,
  RecruiterStatus,
  TalentQuery,
  UpdateMeInput,
} from "./types.ts";

export const queryKeys = {
  me: (userId: string | null) => ["me", userId ?? "anonymous"] as const,
  portfolio: (userId: string | null) => ["portfolio", userId ?? "anonymous"] as const,
  feed: (field: FieldName | null) => ["feed", field ?? "all"] as const,
  jobs: (filter: JobFilter) => ["jobs", filter] as const,
  matchedForYou: ["jobs", "matched-for-you"] as const,
  applications: ["applications"] as const,
  myRoles: ["roles", "mine"] as const,
  dashboard: (roleId: string) => ["dashboard", roleId] as const,
  talent: (query: TalentQuery) => ["talent", query] as const,
  shortlists: (roleId: string | null) => ["shortlists", roleId ?? "all"] as const,
  applicants: (roleId: string) => ["applicants", roleId] as const,
};

// ── Queries ───────────────────────────────────────────────────────────────

/** The signed-in account. Disabled (no request) while signed out. */
export function useMe() {
  const { status, user } = useAuth();
  return useQuery({
    queryKey: queryKeys.me(user?.id ?? null),
    queryFn: () => api.getMe(),
    enabled: status === "signedIn",
    staleTime: 60_000,
  });
}

export function useFeed(field: FieldName | null = null) {
  return useQuery({
    queryKey: queryKeys.feed(field),
    queryFn: () => api.getFeed({ field }),
    placeholderData: keepPreviousData,
  });
}

/** The signed-in designer's projects (drafts included), breakdown and totals. */
export function useMyPortfolio() {
  const { status, user } = useAuth();
  return useQuery({
    queryKey: queryKeys.portfolio(user?.id ?? null),
    queryFn: () => api.getMyPortfolio(),
    enabled: status === "signedIn",
  });
}

export function useJobs(filter: JobFilter) {
  return useQuery({
    queryKey: queryKeys.jobs(filter),
    queryFn: () => api.getJobs({ filter }),
    placeholderData: keepPreviousData,
  });
}

export function useMatchedForYou() {
  return useQuery({ queryKey: queryKeys.matchedForYou, queryFn: () => api.getMatchedForYou() });
}

export function useMyApplications() {
  return useQuery({ queryKey: queryKeys.applications, queryFn: () => api.getMyApplications() });
}

export function useMyRoles() {
  return useQuery({ queryKey: queryKeys.myRoles, queryFn: () => api.getMyRoles() });
}

export function useDashboard(roleId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.dashboard(roleId ?? ""),
    queryFn: () => api.getDashboard(roleId as string),
    enabled: Boolean(roleId),
    placeholderData: keepPreviousData,
  });
}

export function useTalent(query: TalentQuery | null) {
  return useQuery({
    queryKey: queryKeys.talent(query ?? { roleId: "" }),
    queryFn: () => api.searchTalent(query as TalentQuery),
    enabled: Boolean(query?.roleId),
    placeholderData: keepPreviousData,
  });
}

export function useShortlists(roleId: string | null) {
  return useQuery({
    queryKey: queryKeys.shortlists(roleId),
    queryFn: () => api.getShortlists({ roleId }),
    placeholderData: keepPreviousData,
  });
}

// ── Mutations ─────────────────────────────────────────────────────────────

/** Account mutations return the updated account; put it straight in the cache. */
function useAccountMutation<TInput>(fn: (input: TInput) => Promise<Me>) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: fn,
    onSuccess: (me) => queryClient.setQueryData(queryKeys.me(user?.id ?? null), me),
  });
}

export const useUpdateMe = () => useAccountMutation((input: UpdateMeInput) => api.updateMe(input));

export const useCreateDesignerProfile = () =>
  useAccountMutation((input: CreateDesignerProfileInput) => api.createDesignerProfile(input));

export const useCreateCompany = () =>
  useAccountMutation((input: CreateCompanyInput) => api.createCompany(input));

// ── Portfolio mutations ───────────────────────────────────────────────────

/** Publishing or deleting work changes the feed, the breakdown and every match. */
function useInvalidatePortfolio() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [["portfolio"], ["feed"], ["jobs"], ["dashboard"], ["talent"], ["roles"]]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

export interface NewProjectInput extends CreateProjectInput {
  images: File[];
  /** Index in `images` of the cover (default: the first). */
  coverIndex?: number;
}

export type PublishStep =
  | { stage: "creating" }
  | { stage: "uploading"; done: number; total: number }
  | { stage: "publishing" };

/** Thrown when the project was created but a later step failed: it stays a draft. */
export class SavedAsDraftError extends Error {
  readonly projectId: string;
  constructor(cause: unknown, projectId: string) {
    const reason = cause instanceof Error ? cause.message : "Something went wrong.";
    super(`${reason} Your project was saved as a draft — finish it from My Portfolio.`);
    this.name = "SavedAsDraftError";
    this.projectId = projectId;
  }
}

/** Create → upload each image → attach → publish, reporting progress. */
export function usePublishNewProject(onStep?: (step: PublishStep) => void) {
  const invalidate = useInvalidatePortfolio();
  return useMutation({
    mutationFn: async ({
      images,
      coverIndex = 0,
      ...input
    }: NewProjectInput): Promise<MyProject> => {
      onStep?.({ stage: "creating" });
      const project = await api.createProject(input);
      try {
        const cover = images[coverIndex] ?? images[0];
        const ordered = cover ? [cover, ...images.filter((file) => file !== cover)] : [];
        for (const [i, file] of ordered.entries()) {
          onStep?.({ stage: "uploading", done: i, total: ordered.length });
          const uploaded = await api.uploadProjectImage(project.id, file);
          await api.addProjectMedia(project.id, { ...uploaded, isCover: i === 0 });
        }
        onStep?.({ stage: "publishing" });
        return await api.publishProject(project.id);
      } catch (err) {
        throw new SavedAsDraftError(err, project.id);
      }
    },
    onSettled: invalidate,
  });
}

export function usePublishProject() {
  const invalidate = useInvalidatePortfolio();
  return useMutation({
    mutationFn: (projectId: string) => api.publishProject(projectId),
    onSettled: invalidate,
  });
}

export function useDeleteProject() {
  const invalidate = useInvalidatePortfolio();
  return useMutation({
    mutationFn: (projectId: string) => api.deleteProject(projectId),
    onSettled: invalidate,
  });
}

// ── Role mutations (recruiter) ────────────────────────────────────────────

/** A role change rescores candidates and changes Find Jobs for everyone. */
function useInvalidateRoles() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [["roles"], ["dashboard"], ["talent"], ["jobs"]]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

export function useCreateRole() {
  const invalidate = useInvalidateRoles();
  return useMutation({
    mutationFn: (input: CreateRoleInput) => api.createRole(input),
    onSuccess: invalidate,
  });
}

export function useCloseRole() {
  const invalidate = useInvalidateRoles();
  return useMutation({
    mutationFn: (roleId: string) => api.closeRole(roleId),
    onSuccess: invalidate,
  });
}

// ── Pipeline mutations (Phase 4) ──────────────────────────────────────────

/** Anything in the pipeline changes both sides' lists and counts. */
function useInvalidatePipeline() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [
      ["jobs"],
      queryKeys.applications,
      ["applicants"],
      ["shortlists"],
      ["dashboard"],
      ["talent"],
      ["roles"],
    ]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

export function useApplyToRole() {
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: ({ roleId, note }: { roleId: string; note?: string }) =>
      api.applyToRole(roleId, note),
    onSuccess: invalidate,
  });
}

export function useWithdrawApplication() {
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: (roleId: string) => api.withdrawApplication(roleId),
    onSuccess: invalidate,
  });
}

export function useSetRoleSaved() {
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: ({ roleId, saved }: { roleId: string; saved: boolean }) =>
      api.setRoleSaved(roleId, saved),
    onSuccess: invalidate,
  });
}

export function useApplicants(roleId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.applicants(roleId ?? ""),
    queryFn: () => api.getApplicants(roleId as string),
    enabled: Boolean(roleId),
    placeholderData: keepPreviousData,
  });
}

export function useSetApplicationStatus() {
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: ({ applicationId, status }: { applicationId: string; status: RecruiterStatus }) =>
      api.setApplicationStatus(applicationId, status),
    onSuccess: invalidate,
  });
}

export function useAddShortlist() {
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: (params: { roleId: string; designerId: string; note?: string }) =>
      api.addShortlist(params),
    onSuccess: invalidate,
  });
}

export function useRemoveShortlist() {
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: (params: { roleId: string; designerId: string }) => api.removeShortlist(params),
    onSuccess: invalidate,
  });
}
