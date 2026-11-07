import { useState } from "react";
import { MapPin, Plus, Check } from "lucide-react";
import Avatar from "./Avatar.jsx";
import FieldTag from "./FieldTag.jsx";
import MatchBadge from "./MatchBadge.jsx";
import Cover from "./Cover.jsx";
import { getProject } from "../data/seed.js";
import { matchScore, coverageNote } from "../lib/match.js";
import { useRole } from "../context/RoleContext.jsx";

// A candidate (designer) card in the recruiter dashboard / search grid.
// Fit is shown as a plain-language match label — no numeric score.
export default function CandidateCard({ designer, role, onOpen, activeField }) {
  const { showToast } = useRole();
  const [listed, setListed] = useState(false);
  const score = matchScore(designer, role);
  const note = coverageNote(designer, role);
  const covers = designer.projectIds.slice(0, 3).map((id) => getProject(id));

  return (
    <div className="card flex flex-col overflow-hidden">
      <button onClick={() => onOpen(designer)} className="block w-full text-left">
        <div className="flex h-28 w-full">
          {covers.map((p, i) => (
            <Cover
              key={p?.id || i}
              gradient={p?.cover}
              className="h-full flex-1 border-r border-white/40 last:border-0"
            />
          ))}
        </div>
      </button>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <button
            onClick={() => onOpen(designer)}
            className="flex min-w-0 items-center gap-3 text-left"
          >
            <Avatar initials={designer.initials} seed={designer.id} size={44} />
            <div className="min-w-0">
              <h3 className="thai truncate text-[16px] font-semibold text-ink hover:text-teal">
                {designer.name}
              </h3>
              <p className="truncate text-sm text-body">{designer.recruiterTitle}</p>
            </div>
          </button>
          <MatchBadge score={score} />
        </div>

        <p className="mt-2 flex items-center gap-1 text-sm text-muted">
          <MapPin size={13} /> {designer.location} · From ฿{designer.rate.toLocaleString()} / day
        </p>

        <p className="mt-3 text-sm leading-relaxed text-body">{note}</p>

        <div className="mt-3 flex flex-wrap gap-2">
          {designer.fields.map((f) => (
            <FieldTag key={f} field={f} size="sm" active={f === activeField} />
          ))}
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
          {designer.openToWork && (
            <span className="rounded-full bg-teal-wash px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-teal">
              Open to work
            </span>
          )}
          <button
            onClick={() => {
              setListed(true);
              showToast(`${designer.name} shortlisted`);
            }}
            disabled={listed}
            className="btn-outline py-2 disabled:opacity-70"
          >
            {listed ? <Check size={15} /> : <Plus size={15} />}
            {listed ? "Shortlisted" : "Shortlist"}
          </button>
        </div>
      </div>
    </div>
  );
}
