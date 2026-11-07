import { useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import Avatar from "../../components/Avatar.jsx";
import FieldTag from "../../components/FieldTag.jsx";
import MatchBadge from "../../components/MatchBadge.jsx";
import CandidateModal from "../../components/CandidateModal.jsx";
import { shortlist, getDesigner, getRole, roles } from "../../data/seed.js";
import { useRole } from "../../context/RoleContext.jsx";

export default function Shortlists() {
  const { showToast } = useRole();
  const [filter, setFilter] = useState("all");
  const [active, setActive] = useState(null);

  const rows = shortlist.filter((s) => filter === "all" || s.roleId === filter);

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
            className="appearance-none rounded-xl border border-line bg-white py-2.5 pl-4 pr-10 text-[15px] font-medium text-ink outline-none focus:border-teal"
          >
            <option value="all">All roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
          <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
        </div>
      </div>

      <div className="card mt-6 divide-y divide-line">
        {rows.map((s) => {
          const d = getDesigner(s.designerId);
          const role = getRole(s.roleId);
          return (
            <div key={`${s.designerId}-${s.roleId}`} className="flex flex-wrap items-center gap-4 p-5">
              <Avatar initials={d.initials} seed={d.id} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setActive({ designer: d, role })}
                    className="thai text-[17px] font-semibold text-ink hover:text-teal"
                  >
                    {d.name}
                  </button>
                  {s.suggested && (
                    <span className="flex items-center gap-1 rounded-full bg-teal-wash px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal">
                      <Sparkles size={10} /> Suggested by Folio
                    </span>
                  )}
                </div>
                <p className="text-sm text-muted">
                  {d.recruiterTitle} · {d.primaryField} · {d.location}
                </p>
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
              <button
                onClick={() => setActive({ designer: d, role })}
                className="btn-outline py-2"
              >
                Open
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

      <CandidateModal
        designer={active?.designer}
        role={active?.role}
        onClose={() => setActive(null)}
      />
    </div>
  );
}
