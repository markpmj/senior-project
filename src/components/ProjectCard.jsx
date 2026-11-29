import { Heart, Eye } from "lucide-react";
import Avatar from "./Avatar.jsx";
import FieldTag from "./FieldTag.jsx";
import Cover from "./Cover.jsx";
import { formatViews } from "../lib/match.js";

// A single project card in the Discover feed.
export default function ProjectCard({ project, onOpen, activeField }) {
  const { designer } = project;
  return (
    <button
      onClick={() => onOpen(project)}
      className="group card overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-pop"
    >
      <Cover
        gradient={project.cover}
        image={project.coverImage}
        alt={project.title}
        label={project.fields[0]}
        className="h-56 w-full"
      />
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[19px] font-semibold leading-snug text-ink">
            {project.title}
          </h3>
          <span className="mt-0.5 flex shrink-0 items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-muted">
            <Heart size={13} /> {project.appreciations}
          </span>
        </div>
        <div className="mt-3 flex items-center gap-2 text-sm text-muted">
          <Avatar initials={designer.initials} seed={designer.id} size={22} />
          <span className="thai font-medium text-body">{designer.name}</span>
          <span>·</span>
          <span>{designer.location}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {project.fields.map((f) => (
            <FieldTag key={f} field={f} size="sm" active={f === activeField} />
          ))}
        </div>
        <div className="mt-4 flex items-center gap-1.5 border-t border-line pt-3 text-sm text-muted">
          <Eye size={14} /> {formatViews(project.views)}
        </div>
      </div>
    </button>
  );
}
