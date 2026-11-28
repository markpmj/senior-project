import { useNavigate, useOutletContext } from "react-router-dom";
import { Plus, MapPin, Briefcase, Users, Bookmark } from "lucide-react";
import Avatar from "../../components/Avatar.jsx";
import FieldTag from "../../components/FieldTag.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { useMyRoles } from "../../api/hooks.ts";

export default function MyRoles() {
  const { openPostRole } = useOutletContext();
  const navigate = useNavigate();
  const myRoles = useMyRoles();
  const roles = myRoles.data ?? [];

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Open briefs</p>
          <h1 className="page-title mt-1">My Roles</h1>
          <p className="page-sub">
            Every brief Folio is screening against — how many portfolios cleared the line, and how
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
        {roles.map((r) => (
          <div key={r.id} className="card p-6">
            <div className="flex flex-wrap items-start gap-4">
              <Avatar initials={r.companyInitials} seed={r.company} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-[19px] font-semibold text-ink">{r.title}</h3>
                  {r.live && (
                    <span className="rounded-full bg-teal px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                      Live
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
                  <span>{r.salary}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {r.fields.map((f) => (
                    <FieldTag key={f} field={f} size="sm" />
                  ))}
                </div>
                <p className="mt-3 text-sm italic text-body">“{r.brief}”</p>
              </div>
              <div className="flex gap-8 text-center">
                <Count icon={Users} label="Screened" value={r.screened} />
                <Count icon={Bookmark} label="Shortlisted" value={r.shortlisted} />
              </div>
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <button onClick={() => navigate("/talent")} className="btn-outline py-2">
                See matched talent
              </button>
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
