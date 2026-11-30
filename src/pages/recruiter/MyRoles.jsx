import { useNavigate, useOutletContext } from "react-router-dom";
import { Plus, MapPin, Briefcase, Users, Bookmark, Banknote, Inbox } from "lucide-react";
import Avatar from "../../components/Avatar.jsx";
import FieldTag from "../../components/FieldTag.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { useRole } from "../../context/RoleContext.jsx";
import { useCloseRole, useMyRoles } from "../../api/hooks.ts";

export default function MyRoles() {
  const { openPostRole } = useOutletContext();
  const navigate = useNavigate();
  const { showToast } = useRole();
  const myRoles = useMyRoles();
  const closeRole = useCloseRole();
  const roles = myRoles.data ?? [];

  const close = (role) => {
    if (!window.confirm(`Close "${role.title}"? It leaves Find Jobs and stops matching.`)) return;
    closeRole.mutate(role.id, {
      onSuccess: () => showToast(`"${role.title}" is closed`),
      onError: (e) => showToast(e.message),
    });
  };

  const withRole = (path, role) => navigate(`${path}?roleId=${encodeURIComponent(role.id)}`);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Open briefs</p>
          <h1 className="page-title mt-1">My Roles</h1>
          <p className="page-sub">
            Every brief KANSO is screening against — how many portfolios cleared the line, and how
            many you've shortlisted.
          </p>
        </div>
        <button onClick={openPostRole} className="btn-teal mt-2 shrink-0">
          <Plus size={16} /> New role
        </button>
      </div>

      <div className="mt-6 space-y-5">
        {myRoles.isPending && <LoadingBlock />}
        {myRoles.isError && <ErrorBlock error={myRoles.error} onRetry={myRoles.refetch} />}
        {myRoles.isSuccess && roles.length === 0 && (
          <div className="card px-6 py-12 text-center">
            <p className="text-[17px] font-semibold text-ink">No roles yet</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted">
              Post a brief with the creative fields you need — KANSO scores every published
              portfolio against it straight away.
            </p>
            <button onClick={openPostRole} className="btn-teal mx-auto mt-5">
              <Plus size={16} /> Post your first role
            </button>
          </div>
        )}
        {roles.map((r) => (
          <div key={r.id} className={`card p-6 ${r.live ? "" : "opacity-75"}`}>
            <div className="flex flex-wrap items-start gap-4">
              <Avatar initials={r.companyInitials} seed={r.company} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-[19px] font-semibold text-ink">{r.title}</h3>
                  {r.live ? (
                    <span className="rounded-full bg-teal px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                      Live
                    </span>
                  ) : (
                    <span className="rounded-full bg-cloud px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Closed
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                  <span className="font-medium text-teal">{r.company}</span>
                  <span className="flex items-center gap-1">
                    <MapPin size={13} /> {r.location}
                  </span>
                  <span className="flex items-center gap-1">
                    <Briefcase size={13} /> {r.employmentType}
                  </span>
                  {r.remote && (
                    <span className="rounded-full bg-teal-wash px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal">
                      Remote
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Banknote size={13} /> {r.salary}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {r.fields.map((f) => (
                    <FieldTag key={f} field={f} size="sm" />
                  ))}
                </div>
                {r.brief && <p className="mt-3 text-sm italic text-body">“{r.brief}”</p>}
              </div>
              <div className="flex gap-8 text-center">
                <Count icon={Users} label="Screened" value={r.screened} />
                <Count icon={Inbox} label="Applied" value={r.applicants ?? 0} />
                <Count icon={Bookmark} label="Shortlisted" value={r.shortlisted} />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              {r.live ? (
                <>
                  <button onClick={() => withRole("/applicants", r)} className="btn-outline py-2">
                    View applicants
                  </button>
                  <button onClick={() => withRole("/talent", r)} className="btn-outline py-2">
                    See matched talent
                  </button>
                  <button onClick={() => withRole("/dashboard", r)} className="btn-outline py-2">
                    Open dashboard
                  </button>
                  <button
                    onClick={() => close(r)}
                    disabled={closeRole.isPending}
                    className="ml-auto px-3 py-2 text-sm font-semibold text-muted transition hover:text-clay disabled:opacity-50"
                  >
                    Close role
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted">
                    Closed — no longer shown to designers or matched.
                  </p>
                  {(r.applicants ?? 0) > 0 && (
                    <button
                      onClick={() => withRole("/applicants", r)}
                      className="btn-outline ml-auto py-2"
                    >
                      View applicants
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Count({ icon: Icon, label, value }) {
  return (
    <div>
      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
        <Icon size={12} /> {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
    </div>
  );
}
