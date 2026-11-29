import { createContext, useContext } from "react";

export interface AuthUser {
  id: string;
  email: string | null;
}

export type AuthStatus = "loading" | "signedOut" | "signedIn";

export interface SignUpParams {
  email: string;
  password: string;
  displayName: string;
}

export interface AuthContextValue {
  mode: "supabase" | "mock";
  status: AuthStatus;
  user: AuthUser | null;
  signIn(email: string, password: string): Promise<void>;
  /** signedIn is false when the project requires email confirmation first. */
  signUp(params: SignUpParams): Promise<{ signedIn: boolean }>;
  signOut(): Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
