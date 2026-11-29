import { useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth/auth-context.ts";
import { FullPageLoading } from "../../auth/FullPageStatus.tsx";
import { parseView } from "../../auth/routing.ts";
import AuthShell, { FormError, FormField } from "./AuthShell.tsx";

/** Only same-site paths are allowed as a post-login destination. */
function safeNext(value: string | null): string | null {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : null;
}

export default function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const auth = useAuth();
  const [params] = useSearchParams();
  const as = parseView(params.get("as"));
  const next = safeNext(params.get("next"));
  const query = params.toString() ? `?${params.toString()}` : "";

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (auth.status === "loading") return <FullPageLoading />;
  if (auth.status === "signedIn") {
    return <Navigate to={next ?? `/app${as ? `?as=${as}` : ""}`} replace />;
  }

  const isSignup = mode === "signup";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (isSignup) {
        const { signedIn } = await auth.signUp({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
        });
        if (!signedIn) {
          setNotice(`We sent a confirmation link to ${email.trim()}. Open it, then log in.`);
        }
      } else {
        await auth.signIn(email.trim(), password);
      }
      // On success the auth state changes and this page redirects itself.
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title={isSignup ? "Create your Folio account" : "Welcome back"}
      subtitle={
        isSignup
          ? as === "recruiter"
            ? "Hire Thai designers on the strength of their work."
            : "Get discovered for your work, not your résumé."
          : "Log in to your designer or hiring account."
      }
      footer={
        isSignup ? (
          <>
            Already have an account?{" "}
            <Link to={`/login${query}`} className="font-semibold text-teal">
              Log in
            </Link>
          </>
        ) : (
          <>
            New to Folio?{" "}
            <Link to={`/signup${query}`} className="font-semibold text-teal">
              Create an account
            </Link>
          </>
        )
      }
    >
      <form onSubmit={submit} className="card space-y-4 p-6" noValidate={false}>
        {isSignup && (
          <FormField
            id="displayName"
            label="Your name"
            autoComplete="name"
            required
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="ณัฐวดี ศรีสุข"
          />
        )}
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          required
          minLength={isSignup ? 8 : undefined}
          hint={isSignup ? "At least 8 characters." : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <FormError message={error} />
        {notice && (
          <p role="status" className="rounded-xl bg-teal-wash px-4 py-3 text-sm text-teal">
            {notice}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn-teal w-full disabled:opacity-60">
          {busy ? "Please wait…" : isSignup ? "Create account" : "Log in"}
        </button>
      </form>
    </AuthShell>
  );
}
