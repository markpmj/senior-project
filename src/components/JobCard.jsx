import { useState } from "react";
import { MapPin, Briefcase, Heart, Banknote } from "lucide-react";
import Avatar from "./Avatar.jsx";
import FieldTag from "./FieldTag.jsx";
import StatusPill from "./StatusPill.jsx";
import ApplicationTimeline from "./ApplicationTimeline.jsx";
import ApplyModal from "./ApplyModal.jsx";
import { useRole } from "../context/RoleContext.jsx";
import { useSetRoleSaved, useWithdrawApplication } from "../api/hooks.ts";
import { features } from "../api/index.ts";
import { formatDate } from "../lib/applications.js";

const DECIDED = ["hired", "rejected", "withdrawn"];

// A job/brief card on the designer "Find Jobs" and "Applications" pages.
// Fit is described in the WHY block rather than scored with a number.
// `role` is a Job from the API: applied / saved / application / match come
// from the server. `showApplication` adds the note, the status timeline and
// Withdraw (the Applications page).
export default function JobCard({ role, showApplication = false }) {
  const { showToast } = useRole();
  const [applying, setApplying] = useState(false);
  const save = useSetRoleSaved();
  const withdraw = useWithdrawApplication();
  const application = role.application ?? null;
  const status = application?.status;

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

  const withdrawNow = () => {
    if (!window.confirm(`Withdraw your application to ${role.title}?`)) return;
    withdraw.mutate(role.id, {
      onSuccess: () => showToast(`Application to ${role.title} withdrawn`),
      onError: (e) => showToast(e.message),
    });
  };

  return (
    <div className={`card p-6 ${role.live ? "" : "opacity-80"}`}>
      <div className="flex items-start gap-4">
        <Avatar initials={role.companyInitials} seed={role.company} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[19px] font-semibold text-ink">{role.title}</h3>
            {status && <StatusPill status={status} />}
            {!role.live && (
              <span className="rounded-full bg-cloud px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                Role closed
              </span>
            )}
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

      {showApplication && application && (
        <div className="mt-5 grid gap-5 rounded-xl border border-line p-4 sm:grid-cols-[1fr_auto]">
          <div>
            <p className="eyebrow">Your application</p>
            <p className="mt-1 text-sm text-muted">Sent {formatDate(application.appliedAt)}</p>
            {application.coverNote && (
              <p className="mt-2 text-sm italic text-body">“{application.coverNote}”</p>
            )}
          </div>
          <ApplicationTimeline events={application.events} />
        </div>
      )}

      <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
        <span className="flex items-center gap-2 text-[15px] font-medium text-ink">
          <Banknote size={16} className="text-muted" /> {role.salary}
        </span>
        {!features.pipeline ? (
          <span className="text-xs font-medium text-muted">Applying opens soon</span>
        ) : (
          <div className="flex items-center gap-3">
            {(role.live || role.saved) && (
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
            )}
            {role.applied ? (
              showApplication && !DECIDED.includes(status) ? (
                <button
                  onClick={withdrawNow}
                  disabled={withdraw.isPending}
                  className="btn-outline disabled:opacity-60"
                >
                  Withdraw
                </button>
              ) : (
                <button disabled className="btn-teal opacity-60">
                  Applied
                </button>
              )
            ) : (
              role.live && (
                <button onClick={() => setApplying(true)} className="btn-teal">
                  {status === "withdrawn" ? "Apply again" : "Apply"}
                </button>
              )
            )}
          </div>
        )}
      </div>

      {applying && <ApplyModal role={role} onClose={() => setApplying(false)} />}
    </div>
  );
}
