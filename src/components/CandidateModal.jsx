import { Sparkles, MessageSquare, Bookmark, Check } from "lucide-react";
import Modal from "./Modal.jsx";
import Avatar from "./Avatar.jsx";
import FieldTag from "./FieldTag.jsx";
import Cover from "./Cover.jsx";
import StyleBreakdown from "./StyleBreakdown.jsx";
import MatchBadge from "./MatchBadge.jsx";
import { useRole } from "../context/RoleContext.jsx";
import { useShortlistToggle } from "./useShortlistToggle.js";
import { features } from "../api/index.ts";

// Candidate detail modal (opens from a recruiter candidate card or shortlist row).
// Pass the *current* candidate from query data so the Shortlist state stays live.
export default function CandidateModal({ candidate, roleId, onClose }) {
  const { showToast } = useRole();
  const shortlistToggle = useShortlistToggle(
    roleId,
    candidate?.designer ?? {},
    candidate?.shortlisted,
  );
  if (!candidate) return null;

  const { designer, score, explanation, shortlisted } = candidate;
  const samples = designer.projects;
  const hero = samples[0];

  return (
    <Modal open onClose={onClose} maxWidth="max-w-3xl" label={designer.name}>
      <Cover
        gradient={hero?.cover}
        image={hero?.coverImage}
        alt={hero?.title}
        className="h-44 w-full rounded-t-[20px]"
      />
      <div className="px-8 pb-8">
        <div className="relative -mt-10 flex items-end justify-between">
          <Avatar
            initials={designer.initials}
            seed={designer.id}
            size={88}
            className="ring-4 ring-cloud"
          />
          <div className="mb-1 flex flex-col items-end gap-1.5">
            <MatchBadge score={score} size="lg" />
            {designer.openToWork && <p className="text-sm text-muted">Open to work</p>}
          </div>
        </div>

        <h2 className="thai mt-3 text-[24px] font-extrabold tracking-tight text-ink">
          {designer.name}
        </h2>
        <p className="text-[15px] text-body">
          {designer.recruiterTitle} · {designer.primaryField} · {designer.location}
        </p>

        <p className="mt-4 text-[15px] text-body">{explanation}</p>

        {designer.aiSummary && (
          <div className="mt-5 rounded-card border border-teal/15 bg-teal-wash/60 p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-teal">
              <Sparkles size={15} /> AI portfolio summary
            </p>
            <p className="mt-2 text-[15px] leading-relaxed text-body">{designer.aiSummary}</p>
          </div>
        )}

        <div className="mt-6 grid gap-8 md:grid-cols-2">
          <div>
            <p className="eyebrow">Fields they work in</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {designer.fields.map((f) => (
                <FieldTag key={f} field={f} />
              ))}
            </div>
            {designer.bio && (
              <p className="thai mt-3 text-sm leading-relaxed text-muted">{designer.bio}</p>
            )}
            <div className="mt-4 flex gap-10">
              <div>
                <p className="eyebrow">Rate</p>
                <p className="mt-1 text-[15px] text-ink">
                  {designer.rate > 0
                    ? `From ฿${designer.rate.toLocaleString()} / day`
                    : "Not stated"}
                </p>
              </div>
              <div>
                <p className="eyebrow">Languages</p>
                <p className="mt-1 text-[15px] text-ink">{designer.languages || "Not stated"}</p>
              </div>
            </div>
          </div>
          <div>
            <p className="eyebrow">Style breakdown</p>
            <div className="mt-2">
              <StyleBreakdown breakdown={designer.styleBreakdown} />
            </div>
          </div>
        </div>

        <p className="eyebrow mt-7">Work samples</p>
        <div className="mt-2 grid grid-cols-3 gap-3">
          {samples.slice(0, 3).map((p) => (
            <div key={p.id} className="overflow-hidden rounded-card border border-line bg-white">
              <Cover
                gradient={p.cover}
                image={p.coverImage}
                alt={p.title}
                className="h-24 w-full"
              />
              <p className="truncate px-3 py-2 text-xs font-medium text-ink">{p.title}</p>
            </div>
          ))}
        </div>

        <div className="mt-7 flex items-center justify-end gap-3 border-t border-line pt-5">
          <button
            onClick={() => showToast(`Message sent to ${designer.name}`)}
            className="btn-outline"
          >
            <MessageSquare size={16} /> Message
          </button>
          <button
            onClick={shortlistToggle.toggle}
            disabled={!features.pipeline || shortlistToggle.pending}
            aria-pressed={shortlisted}
            title={
              !features.pipeline
                ? "Shortlists are coming soon"
                : shortlisted
                  ? "Remove from shortlist"
                  : undefined
            }
            className="btn-teal disabled:opacity-70"
          >
            {shortlisted ? <Check size={16} /> : <Bookmark size={16} />}
            {!features.pipeline
              ? "Shortlists coming soon"
              : shortlisted
                ? "Shortlisted"
                : "Shortlist"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
