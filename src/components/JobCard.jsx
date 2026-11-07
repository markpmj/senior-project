import { useState } from "react";
import { MapPin, Briefcase, Heart, Plus, Banknote } from "lucide-react";
import Avatar from "./Avatar.jsx";
import FieldTag from "./FieldTag.jsx";
import { useRole } from "../context/RoleContext.jsx";

// A job/brief card on the designer "Find Jobs" page.
// Fit is described in the WHY block rather than scored with a number.
export default function JobCard({ role, hasPortfolio = false, onApply, onSave }) {
  const { showToast } = useRole();
  const [saved, setSaved] = useState(false);
  const [applied, setApplied] = useState(false);

  return (
    <div className="card p-6">
      <div className="flex items-start gap-4">
        <Avatar initials={role.companyInitials} seed={role.company} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-[19px] font-semibold text-ink">{role.title}</h3>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="font-medium text-teal">{role.company}</span>
            <span className="flex items-center gap-1">
              <MapPin size={13} /> {role.location}
            </span>
            <span className="flex items-center gap-1">
              <Briefcase size={13} /> {role.employmentType}
            </span>
            {role.remote && (
              <span className="rounded-full bg-teal-wash px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal">
                Remote
              </span>
            )}
            <button className="text-xs font-semibold text-muted transition hover:text-teal">
              + Follow
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-cloud/70 px-4 py-3">
        <p className="eyebrow mb-1">
          {hasPortfolio ? "Why you match" : "Possible match · why"}
        </p>
        <p className="text-sm text-body">
          {hasPortfolio
            ? "Your portfolio overlaps with this brief across its core fields."
            : "Add portfolio work and Folio will explain this match."}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {role.fields.map((f) => (
          <FieldTag key={f} field={f} size="sm" />
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
        <span className="flex items-center gap-2 text-[15px] font-medium text-ink">
          <Banknote size={16} className="text-muted" /> {role.salary}
        </span>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setSaved((s) => !s);
              showToast(saved ? "Removed from saved" : "Saved to your pipeline");
              onSave?.(role);
            }}
            className={`grid h-10 w-10 place-items-center rounded-full border transition ${
              saved
                ? "border-teal bg-teal-wash text-teal"
                : "border-line text-muted hover:border-teal/40 hover:text-teal"
            }`}
            aria-label="Save brief"
          >
            <Heart size={16} fill={saved ? "#15716B" : "none"} />
          </button>
          <button
            onClick={() => {
              setApplied(true);
              showToast(`Applied to ${role.title}`);
              onApply?.(role);
            }}
            disabled={applied}
            className="btn-teal disabled:opacity-60"
          >
            {applied ? "Applied" : "Apply"}
          </button>
        </div>
      </div>
    </div>
  );
}
