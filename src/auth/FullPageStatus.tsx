import { useNavigate } from "react-router-dom";
import { useAuth } from "./auth-context.ts";

export function FullPageLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-cloud" role="status">
      <div className="flex flex-col items-center gap-3 text-sm text-muted">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-teal/25 border-t-teal" />
        {label}
      </div>
    </div>
  );
}

export function FullPageError({ error, onRetry }: { error: Error | null; onRetry?: () => void }) {
  const { signOut, mode } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="grid min-h-screen place-items-center bg-cloud px-6" role="alert">
      <div className="card max-w-md p-8 text-center">
        <p className="text-[19px] font-bold text-ink">We couldn't load your account</p>
        <p className="mt-2 text-sm text-muted">{error?.message ?? "Please try again."}</p>
        <div className="mt-6 flex justify-center gap-3">
          {onRetry && (
            <button onClick={() => onRetry()} className="btn-teal">
              Try again
            </button>
          )}
          {mode === "supabase" && (
            <button
              onClick={async () => {
                await signOut();
                navigate("/");
              }}
              className="btn-outline"
            >
              Log out
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
