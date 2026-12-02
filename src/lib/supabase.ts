// Supabase client — Auth (sign-up, log-in, sessions), Storage uploads and, in
// VITE_API_MODE=supabase, every API call through the kanso_api RPC
// (docs/ARCHITECTURE.md §3.2).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  url && publishableKey
    ? createClient(url, publishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null;

const apiMode = import.meta.env.VITE_API_MODE;

/**
 * "supabase" → real accounts (VITE_API_MODE=supabase or the legacy http, with
 *              Supabase configured).
 * "mock"     → always signed in as the demo user; no backend needed.
 */
export const authMode: "supabase" | "mock" =
  (apiMode === "supabase" || apiMode === "http") && supabase ? "supabase" : "mock";

/** Current access token for the API, or null when signed out / in mock mode. */
export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Try to refresh an expired session; true when a fresh token is available. */
export async function refreshAccessToken(): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.auth.refreshSession();
  return !error && Boolean(data.session);
}
