// Shared loading / error placeholders for data-driven sections.

export function LoadingBlock({ label = "Loading…" }) {
  return (
    <div className="card px-6 py-12 text-center text-sm text-muted" role="status">
      {label}
    </div>
  );
}

export function ErrorBlock({ error, onRetry }) {
  return (
    <div className="card px-6 py-12 text-center" role="alert">
      <p className="text-[15px] font-semibold text-ink">Something went wrong</p>
      <p className="mt-1 text-sm text-muted">{error?.message ?? "Please try again."}</p>
      {onRetry && (
        <button onClick={() => onRetry()} className="btn-outline mt-4">
          Try again
        </button>
      )}
    </div>
  );
}
