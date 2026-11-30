import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { authMode, supabase } from "../lib/supabase.ts";
import { AuthContext, type AuthContextValue, type AuthStatus, type AuthUser } from "./auth-context.ts";

const DEMO_USER: AuthUser = { id: "demo-user", email: "demo@kanso.example" };

// Supabase messages are fine for developers; these read better on a form.
const FRIENDLY: Record<string, string> = {
  "Invalid login credentials": "That email and password don't match an account.",
  "User already registered": "An account with this email already exists — log in instead.",
  "Email not confirmed": "Confirm your email address first (check your inbox), then log in.",
};
const friendly = (message: string) => FRIENDLY[message] ?? message;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>(authMode === "mock" ? "signedIn" : "loading");
  const [user, setUser] = useState<AuthUser | null>(authMode === "mock" ? DEMO_USER : null);
  const lastUserId = useRef<string | null | undefined>(undefined);

  const applySession = useCallback(
    (session: Session | null) => {
      const next = session?.user ? { id: session.user.id, email: session.user.email ?? null } : null;
      // A different person (or nobody) — never show the previous user's data.
      if (lastUserId.current !== undefined && lastUserId.current !== (next?.id ?? null)) {
        queryClient.clear();
      }
      lastUserId.current = next?.id ?? null;
      setUser(next);
      setStatus(next ? "signedIn" : "signedOut");
    },
    [queryClient],
  );

  useEffect(() => {
    if (authMode === "mock" || !supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) applySession(data.session);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => applySession(session));
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [applySession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      mode: authMode,
      status,
      user,
      async signIn(email, password) {
        if (!supabase || authMode === "mock") return;
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(friendly(error.message));
      },
      async signUp({ email, password, displayName }) {
        if (!supabase || authMode === "mock") return { signedIn: true };
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName },
            emailRedirectTo: `${window.location.origin}/app`,
          },
        });
        if (error) throw new Error(friendly(error.message));
        return { signedIn: Boolean(data.session) };
      },
      async signOut() {
        if (!supabase || authMode === "mock") return;
        await supabase.auth.signOut();
        queryClient.clear();
      },
    }),
    [status, user, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
