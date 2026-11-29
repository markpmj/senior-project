import { MapPin, Briefcase, Heart, Banknote } from "lucide-react";
import Avatar from "./Avatar.jsx";
import FieldTag from "./FieldTag.jsx";
import { useRole } from "../context/RoleContext.jsx";
import { useApplyToRole, useSetRoleSaved } from "../api/hooks.ts";
import { features } from "../api/index.ts";

// A job/brief card on the designer "Find Jobs" and "Applications" pages.
// Fit is described in the WHY block rather than scored with a number.
// `role` is a Job from the API: applied / saved / match come from the server.
export default function JobCard({ role }) {
  const { showToast } = useRole();
  const apply = useApplyToRole();
  const save = useSetRoleSaved();

  const toggleSave = () => {
    const next = !role.saved;
    save.mutate(
      { roleId: role.id, saved: next },
      {
        onSuccess: () => showToast(next ? "Saved to your pipeline" : "Removed from saved"),
        onError: (e) => showToast(e.message),
      },
    );
  };

  const applyNow = () => {
    apply.mutate(role.id, {
      onSuccess: () => showToast(`Applied to ${role.title}`),
      onError: (e) => showToast(e.message),
    });
  };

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
        <p className="eyebrow mb-1">{role.match ? "Why you match" : "Possible match · why"}</p>
        <p className="text-sm text-body">
          {role.match
            ? role.match.explanation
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
        {!features.pipeline ? (
          <span className="text-xs font-medium text-muted">Applying opens soon</span>
        ) : (
          <div className="flex items-center gap-3">
            <button
              onClick={toggleSave}
              disabled={save.isPending}
              className={`grid h-10 w-10 place-items-center rounded-full border transition ${
                role.saved
                  ? "border-teal bg-teal-wash text-teal"
                  : "border-line text-muted hover:border-teal/40 hover:text-teal"
              }`}
              aria-label={role.saved ? "Remove from saved" : "Save brief"}
              aria-pressed={role.saved}
            >
              <Heart size={16} fill={role.saved ? "#15716B" : "none"} />
            </button>
            <button
              onClick={applyNow}
              disabled={role.applied || apply.isPending}
              className="btn-teal disabled:opacity-60"
            >
              {role.applied ? "Applied" : "Apply"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
