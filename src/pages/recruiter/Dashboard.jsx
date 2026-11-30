import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  Briefcase,
  Sparkles,
  Bookmark,
  ScanLine,
  ChevronDown,
  Timer,
  Search,
  Plus,
} from "lucide-react";
import CandidateCard from "../../components/CandidateCard.jsx";
import CandidateModal from "../../components/CandidateModal.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { useDashboard, useMyRoles } from "../../api/hooks.ts";
import { useSelectedRole } from "./useSelectedRole.js";

export default function Dashboard() {
  const navigate = useNavigate();
  const { openPostRole } = useOutletContext();
  const myRoles = useMyRoles();
  const { roles, roleId, selectRole } = useSelectedRole(myRoles.data);
  const [activeId, setActiveId] = useState(null);
  const dashboard = useDashboard(roleId);
  const data = dashboard.data;
  // Look the open candidate up in fresh data so its Shortlist state stays live.
  const activeCandidate = data?.candidates.find((c) => c.designer.id === activeId) ?? null;

  if (myRoles.isSuccess && roles.length === 0) {
    return (
      <div>
        <p className="eyebrow">Hiring desk</p>
        <h1 className="page-title mt-1">Dashboard</h1>
        <div className="card mt-6 px-6 py-12 text-center">
          <p className="text-[17px] font-semibold text-ink">No live roles yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Post a role and KANSO screens every published portfolio against it — the best fits show
            up here before you've opened a single one.
          </p>
          <button onClick={openPostRole} className="btn-teal mx-auto mt-5">
            <Plus size={16} /> Post a role
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Hiring desk</p>
            <h1 className="page-title mt-1">Dashboard</h1>
            <p className="page-sub">
              Portfolios screened against your brief before you've opened a single one.
            </p>
          </div>
          <div className="mt-2 text-right">
            <p className="eyebrow">Scoring against</p>
            <div className="relative mt-2">
              <select
                value={roleId ?? ""}
                onChange={(e) => selectRole(e.target.value)}
                aria-label="Scoring against role"
                className="appearance-none rounded-xl border border-line bg-white py-2.5 pl-4 pr-10 text-[15px] font-medium text-ink outline-none focus:border-teal"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} · {r.company}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
              />
            </div>
          </div>
        </div>

        {dashboard.isError ? (
          <div className="mt-6">
            <ErrorBlock error={dashboard.error} onRetry={dashboard.refetch} />
          </div>
        ) : !data ? (
          <div className="mt-6">
            <LoadingBlock />
          </div>
        ) : (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile
                icon={Briefcase}
                label="Open roles"
                value={data.stats.openRoles}
                sub="Live briefs on KANSO"
              />
              <StatTile
                icon={Sparkles}
                label="Strong matches"
                value={data.stats.strongMatches}
                sub={`Top fits for ${data.role.title}`}
              />
              <StatTile
                icon={Bookmark}
                label="Shortlisted"
                value={data.stats.shortlisted}
                sub="Candidates you've saved"
              />
              <StatTile
                icon={ScanLine}
                label="Portfolios auto-screened"
                value={data.stats.autoScreened}
                sub="Categorised from their work"
              />
            </div>

            <div className="mt-8 flex items-center justify-between">
              <h2 className="text-[22px] font-bold text-ink">Top matches</h2>
              <span className="text-sm text-muted">
                {data.role.title} · {data.role.location}
              </span>
            </div>
            {data.candidates.length === 0 && (
              <div className="card mt-4 px-6 py-10 text-center">
                <p className="font-semibold text-ink">No portfolios to screen yet</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-muted">
                  Designers are matched as soon as they publish work. Check back soon, or widen the
                  brief's creative fields.
                </p>
              </div>
            )}
            <div className="mt-4 grid gap-6 sm:grid-cols-2">
              {data.candidates.map((c) => (
                <CandidateCard
                  key={c.designer.id}
                  candidate={c}
                  roleId={data.role.id}
                  onOpen={(cand) => setActiveId(cand.designer.id)}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Right rail — stays put while the middle column scrolls */}
      <aside className="space-y-5 lg:sticky lg:top-0 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <div className="card p-5">
          <h3 className="text-[15px] font-semibold text-ink">Hiring pipeline</h3>
          <p className="mt-1 text-sm text-muted">How this brief is narrowing down right now.</p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-sand/25 px-2.5 py-1 text-xs font-semibold text-clay">
            <Timer size={12} /> ≈ 2h of screening saved
          </span>
          {data && (
            <div className="mt-5 space-y-4">
              <FunnelRow label="Sourced" value={data.funnel.sourced} total={data.funnel.sourced} />
              <FunnelRow
                label="Cleared screening"
                value={data.funnel.cleared}
                total={data.funnel.sourced}
              />
              <FunnelRow
                label="Shortlisted"
                value={data.funnel.shortlisted}
                total={data.funnel.sourced}
              />
              {data.stats.applicants !== undefined && (
                <FunnelRow
                  label="Applied"
                  value={data.stats.applicants}
                  total={Math.max(data.funnel.sourced, data.stats.applicants)}
                />
              )}
              {data.stats.applicants > 0 && (
                <button
                  onClick={() => navigate(`/applicants?roleId=${encodeURIComponent(roleId)}`)}
                  className="btn-outline w-full py-2"
                >
                  Review {data.stats.applicants} applicant{data.stats.applicants === 1 ? "" : "s"}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="card p-5">
          <h3 className="text-[15px] font-semibold text-ink">How this works</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Every portfolio is tagged by creative field the moment it's published. KANSO compares
            that mix to the fields in your brief, weights it by how much of their practice each
            field represents, and describes the fit in plain language.
          </p>
          <button
            onClick={() =>
              navigate(roleId ? `/talent?roleId=${encodeURIComponent(roleId)}` : "/talent")
            }
            className="btn-outline mt-4 w-full"
          >
            <Search size={15} /> Search by the work
          </button>
        </div>
      </aside>

      <CandidateModal
        candidate={activeCandidate}
        roleId={data?.role.id}
        onClose={() => setActiveId(null)}
      />
    </div>
  );
}

function StatTile({ icon: Icon, label, value, sub }) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <p className="eyebrow">{label}</p>
        <Icon size={18} className="text-teal" />
      </div>
      <p className="mt-3 text-[34px] font-extrabold leading-none text-ink">{value}</p>
      <p className="mt-3 text-xs text-muted">{sub}</p>
    </div>
  );
}

function FunnelRow({ label, value, total }) {
  const pct = total ? Math.max(6, (value / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-body">{label}</span>
        <span className="font-semibold text-ink">{value}</span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-cloud">
        <div className="h-full rounded-full bg-teal" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
