// TanStack Query hooks — the only way pages and components get server data.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/auth-context.ts";
import { api } from "./index.ts";
import type {
  CreateCompanyInput,
  CreateDesignerProfileInput,
  FieldName,
  JobFilter,
  Me,
  TalentQuery,
  UpdateMeInput,
} from "./types.ts";

export const queryKeys = {
  me: (userId: string | null) => ["me", userId ?? "anonymous"] as const,
  feed: (field: FieldName | null) => ["feed", field ?? "all"] as const,
  jobs: (filter: JobFilter) => ["jobs", filter] as const,
  matchedForYou: ["jobs", "matched-for-you"] as const,
  applications: ["applications"] as const,
  myRoles: ["roles", "mine"] as const,
  dashboard: (roleId: string) => ["dashboard", roleId] as const,
  talent: (query: TalentQuery) => ["talent", query] as const,
  shortlists: (roleId: string | null) => ["shortlists", roleId ?? "all"] as const,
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

export function useApplyToRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => api.applyToRole(roleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.applications });
    },
  });
}

export function useSetRoleSaved() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, saved }: { roleId: string; saved: boolean }) =>
      api.setRoleSaved(roleId, saved),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.applications });
    },
  });
}

export function useAddShortlist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { roleId: string; designerId: string }) => api.addShortlist(params),
    onSuccess: () => {
      for (const key of [["dashboard"], ["talent"], ["shortlists"], ["roles"]]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}
