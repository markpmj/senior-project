import { Navigate, useSearchParams } from "react-router-dom";
import { useMe } from "../../api/hooks.ts";
import { FullPageError, FullPageLoading } from "../../auth/FullPageStatus.tsx";
import { homeFor, parseView } from "../../auth/routing.ts";

/** /app — after log-in or sign-up, send the user to the right home page. */
export default function AppHome() {
  const me = useMe();
  const [params] = useSearchParams();

  if (me.isPending) return <FullPageLoading label="Loading your account…" />;
  if (me.isError) return <FullPageError error={me.error} onRetry={() => me.refetch()} />;
  return <Navigate to={homeFor(me.data, parseView(params.get("as")))} replace />;
}
