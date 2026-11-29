import { MapPin, Plus, Check } from "lucide-react";
import Avatar from "./Avatar.jsx";
import FieldTag from "./FieldTag.jsx";
import MatchBadge from "./MatchBadge.jsx";
import Cover from "./Cover.jsx";
import { useShortlistToggle } from "./useShortlistToggle.js";
import { features } from "../api/index.ts";

// A candidate (designer) card in the recruiter dashboard / search grid.
// Fit is shown as a plain-language match label — no numeric score.
// `candidate` comes from the API (score, explanation, shortlisted and applied
// are server values).
export default function CandidateCard({ candidate, roleId, onOpen, activeField }) {
  const { designer, score, explanation, shortlisted } = candidate;
  const covers = designer.projects.slice(0, 3);
  const { toggle: shortlist, pending } = useShortlistToggle(roleId, designer, shortlisted);

  return (
    <div className="card flex flex-col overflow-hidden">
      <button onClick={() => onOpen(candidate)} className="block w-full text-left">
        <div className="flex h-28 w-full">
          {covers.map((p) => (
            <Cover
              key={p.id}
              gradient={p.cover}
              image={p.coverImage}
              alt={p.title}
              className="h-full flex-1 border-r border-white/40 last:border-0"
            />
          ))}
        </div>
      </button>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <button
            onClick={() => onOpen(candidate)}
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
          <MapPin size={13} />{" "}
          {[designer.location, designer.rate > 0 && `From ฿${designer.rate.toLocaleString()} / day`]
            .filter(Boolean)
            .join(" · ")}
        </p>

        <p className="mt-3 text-sm leading-relaxed text-body">{explanation}</p>

        <div className="mt-3 flex flex-wrap gap-2">
          {designer.fields.map((f) => (
            <FieldTag key={f} field={f} size="sm" active={f === activeField} />
          ))}
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          {candidate.applied && (
            <span className="rounded-full bg-teal px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white">
              Applied
            </span>
          )}
          {designer.openToWork && (
            <span className="rounded-full bg-teal-wash px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-teal">
              Open to work
            </span>
          )}
          {features.pipeline ? (
            <button
              onClick={shortlist}
              disabled={pending}
              aria-pressed={shortlisted}
              title={shortlisted ? "Remove from shortlist" : undefined}
              className="btn-outline ml-auto py-2 disabled:opacity-70"
            >
              {shortlisted ? <Check size={15} /> : <Plus size={15} />}
              {shortlisted ? "Shortlisted" : "Shortlist"}
            </button>
          ) : (
            <span className="ml-auto text-xs font-medium text-muted">Shortlists coming soon</span>
          )}
        </div>
      </div>
    </div>
  );
}
