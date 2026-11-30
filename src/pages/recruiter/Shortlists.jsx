import { useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import Avatar from "../../components/Avatar.jsx";
import FieldTag from "../../components/FieldTag.jsx";
import MatchBadge from "../../components/MatchBadge.jsx";
import CandidateModal from "../../components/CandidateModal.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { useRole } from "../../context/RoleContext.jsx";
import { useMyRoles, useRemoveShortlist, useShortlists } from "../../api/hooks.ts";
import { features } from "../../api/index.ts";

const entryKey = (s) => `${s.designer.id}-${s.role.id}`;

export default function Shortlists() {
  const { showToast } = useRole();
  const [filter, setFilter] = useState("all");
  const [activeKey, setActiveKey] = useState(null);
  const { data: roles = [] } = useMyRoles();
  const shortlists = useShortlists(filter === "all" ? null : filter);
  const removeShortlist = useRemoveShortlist();
  const rows = shortlists.data ?? [];

  const remove = (s) =>
    removeShortlist.mutate(
      { roleId: s.role.id, designerId: s.designer.id },
      {
        onSuccess: () => showToast(`${s.designer.name} removed from the shortlist`),
        onError: (e) => showToast(e.message),
      },
    );

  const activeEntry = rows.find((s) => entryKey(s) === activeKey);
  const activeCandidate = activeEntry
    ? {
        designer: activeEntry.designer,
        score: activeEntry.score,
        explanation: activeEntry.explanation,
        shortlisted: true,
      }
    : null;

  if (!features.pipeline) {
    return (
      <div>
        <p className="eyebrow">Saved candidates</p>
        <h1 className="page-title mt-1">Shortlists</h1>
        <div className="card mt-6 px-6 py-14 text-center">
          <p className="text-[17px] font-semibold text-ink">Shortlists are coming soon</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Your roles are already matched against every portfolio — see them on the Dashboard and
            in Search Talent. Saving candidates to a shortlist arrives in the next update.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Saved candidates</p>
          <h1 className="page-title mt-1">Shortlists</h1>
          <p className="page-sub">
            The portfolios you're seriously considering, with the brief each one is up for.
          </p>
        </div>
        <div className="relative mt-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter by role"
            className="appearance-none rounded-xl border border-line bg-white py-2.5 pl-4 pr-10 text-[15px] font-medium text-ink outline-none focus:border-teal"
          >
            <option value="all">All roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
          <ChevronDown
            size={16}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
          />
        </div>
      </div>

      <div className="mt-6">
        {shortlists.isPending ? (
          <LoadingBlock />
        ) : shortlists.isError ? (
          <ErrorBlock error={shortlists.error} onRetry={shortlists.refetch} />
        ) : (
          <div className="card divide-y divide-line">
            {rows.map((s) => {
              const { designer: d, role } = s;
              return (
                <div key={entryKey(s)} className="flex flex-wrap items-center gap-4 p-5">
                  <Avatar initials={d.initials} seed={d.id} size={48} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setActiveKey(entryKey(s))}
                        className="thai text-[17px] font-semibold text-ink hover:text-teal"
                      >
                        {d.name}
                      </button>
                      {s.suggested && (
                        <span className="flex items-center gap-1 rounded-full bg-teal-wash px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal">
                          <Sparkles size={10} /> Suggested by KANSO
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted">
                      {[d.recruiterTitle, d.primaryField, d.location].filter(Boolean).join(" · ")}
                    </p>
                    {s.note && <p className="mt-1 text-sm italic text-body">“{s.note}”</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {d.fields.map((f) => (
                        <FieldTag key={f} field={f} size="sm" />
                      ))}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="eyebrow">Up for</p>
                    <p className="text-sm font-medium text-ink">{role.title}</p>
                  </div>
                  <MatchBadge score={s.score} />
                  <button onClick={() => setActiveKey(entryKey(s))} className="btn-outline py-2">
                    Open
                  </button>
                  <button
                    onClick={() => remove(s)}
                    disabled={removeShortlist.isPending}
                    className="px-2 py-2 text-sm font-semibold text-muted transition hover:text-clay disabled:opacity-50"
                    aria-label={`Remove ${d.name} from the shortlist for ${role.title}`}
                  >
                    Remove
                  </button>
                </div>
              );
            })}
            {rows.length === 0 && (
              <div className="p-10 text-center text-sm text-muted">
                No shortlisted candidates for this role yet.
              </div>
            )}
          </div>
        )}
      </div>

      <CandidateModal
        candidate={activeCandidate}
        roleId={activeEntry?.role.id}
        onClose={() => setActiveKey(null)}
      />
    </div>
  );
}
