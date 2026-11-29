import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useMe } from "../api/hooks.ts";
import { FullPageError, FullPageLoading } from "./FullPageStatus.tsx";
import RequireSignedIn from "./RequireSignedIn.tsx";
import { guardRedirect } from "./routing.ts";

/**
 * Guards the app pages: signed in, account loaded, and the right profile for
 * the page (designer pages need a designer profile, recruiter pages a company).
 */
export default function RequireAccount({ children }: { children: ReactNode }) {
  return (
    <RequireSignedIn>
      <AccountGate>{children}</AccountGate>
    </RequireSignedIn>
  );
}

function AccountGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const { pathname } = useLocation();

  if (me.isPending) return <FullPageLoading label="Loading your account…" />;
  if (me.isError) return <FullPageError error={me.error} onRetry={() => me.refetch()} />;

  const redirect = guardRedirect(me.data, pathname);
  if (redirect) return <Navigate to={redirect} replace />;
  return <>{children}</>;
}
