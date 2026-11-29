import { Eye, Heart } from "lucide-react";
import Modal from "./Modal.jsx";
import Avatar from "./Avatar.jsx";
import FieldTag from "./FieldTag.jsx";
import Cover from "./Cover.jsx";
import MatchRing from "./MatchRing.jsx";
import { formatViews } from "../lib/match.js";

// Project detail modal (opens from a Discover card).
export default function ProjectModal({ project, onClose }) {
  if (!project) return null;
  const { designer } = project;

  return (
    <Modal open={!!project} onClose={onClose} maxWidth="max-w-3xl" label={project.title}>
      <div className="p-8 pt-7">
        <div className="flex items-start justify-between gap-6 pr-8">
          <h2 className="text-[26px] font-extrabold tracking-tight text-ink">
            {project.title}
          </h2>
          <div className="mt-1 flex shrink-0 items-center gap-3 text-sm text-muted">
            <span className="flex items-center gap-1.5">
              <Eye size={15} /> {formatViews(project.views)}
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1">
              <Heart size={13} /> {project.appreciations}
            </span>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2.5">
          <Avatar initials={designer.initials} seed={designer.id} size={34} />
          <div className="leading-tight">
            <p className="thai text-[15px] font-semibold text-ink">{designer.name}</p>
            <p className="text-xs text-muted">
              {designer.recruiterTitle} · {designer.primaryField} · {designer.location}
            </p>
          </div>
        </div>

        <Cover
          gradient={project.cover}
          image={project.coverImage}
          alt={project.title}
          label={project.fields[0]}
          className={`mt-5 w-full rounded-card ${project.coverImage ? "h-80" : "h-52"}`}
        />

        {project.description && (
          <p className="mt-6 whitespace-pre-line text-[17px] leading-relaxed text-body">{project.description}</p>
        )}

        {(project.tools?.length > 0 || project.linkUrl) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted">
            {project.tools?.map((t) => (
              <span key={t} className="rounded-full border border-line bg-white px-2.5 py-0.5">
                {t}
              </span>
            ))}
            {project.linkUrl && (
              <a
                href={project.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-teal hover:underline"
              >
                View project ↗
              </a>
            )}
          </div>
        )}

        <p className="eyebrow mt-6">Categorised by Folio</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {project.fields.map((f) => (
            <FieldTag key={f} field={f} />
          ))}
        </div>

        <div className="mt-6 flex items-center gap-10 border-t border-line pt-5">
          <div>
            <p className="eyebrow">Role</p>
            <p className="mt-1 text-[15px] text-ink">{project.role}</p>
          </div>
          <div className="flex items-center gap-3">
            <MatchRing score={project.fieldDepth} size={52} />
            <div>
              <p className="eyebrow">Field depth</p>
              <p className="mt-1 text-[15px] text-ink">{project.fields.length} fields</p>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
