import { useOutletContext } from "react-router-dom";
import { LayoutGrid, Plus, Sparkles, Eye, Heart, Images, Trash2, Send } from "lucide-react";
import Cover from "../../components/Cover.jsx";
import FieldTag from "../../components/FieldTag.jsx";
import StyleBreakdown from "../../components/StyleBreakdown.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { useRole } from "../../context/RoleContext.jsx";
import { useDeleteProject, useMyPortfolio, usePublishProject } from "../../api/hooks.ts";

export default function MyPortfolio() {
  const { openUpload } = useOutletContext();
  const portfolio = useMyPortfolio();
  const data = portfolio.data;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Your work</p>
            <h1 className="page-title mt-1">My Portfolio</h1>
            <p className="page-sub">
              {data?.projects.length
                ? "Everything you've published, plus drafts only you can see."
                : "Publish your first project — this is what recruiters actually see."}
            </p>
          </div>
          <button onClick={openUpload} className="btn-teal mt-2 shrink-0">
            <Plus size={16} /> Add project
          </button>
        </div>

        <div className="mt-6">
          {portfolio.isPending ? (
            <LoadingBlock />
          ) : portfolio.isError ? (
            <ErrorBlock error={portfolio.error} onRetry={portfolio.refetch} />
          ) : data.projects.length === 0 ? (
            <div className="card flex flex-col items-center justify-center px-6 py-16 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-teal-wash text-teal">
                <LayoutGrid size={24} />
              </span>
              <h3 className="mt-4 text-[22px] font-bold text-ink">Your portfolio is a blank canvas</h3>
              <p className="mt-2 max-w-md text-[15px] text-muted">
                Upload images, tag the creative fields, and Folio will start matching you to briefs.
              </p>
              <button onClick={openUpload} className="btn-teal mt-6">
                <Plus size={16} /> Add your first project
              </button>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2">
              {data.projects.map((p) => (
                <PortfolioCard key={p.id} project={p} />
              ))}
            </div>
          )}
        </div>
      </div>

      <aside className="space-y-5 lg:sticky lg:top-0 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
              <Sparkles size={15} className="text-teal" /> Style breakdown
            </h3>
            <span className="rounded-full bg-cloud px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
              Auto
            </span>
          </div>
          <p className="mt-3 text-sm text-muted">How your published work breaks down across creative fields.</p>
          <div className="mt-4">
            {data?.breakdown.length ? (
              <StyleBreakdown breakdown={data.breakdown} />
            ) : (
              <p className="text-sm text-muted">Publish a tagged project and Folio will map the shape of your practice here.</p>
            )}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-[15px] font-semibold text-ink">Portfolio analytics</h3>
          <div className="mt-4 grid grid-cols-2 gap-y-4">
            <Stat icon={Eye} label="Views" value={data?.totals.views ?? 0} />
            <Stat icon={Heart} label="Appreciations" value={data?.totals.appreciations ?? 0} />
            <Stat icon={Send} label="Published" value={data?.totals.published ?? 0} />
            <Stat icon={LayoutGrid} label="Drafts" value={data?.totals.drafts ?? 0} />
          </div>
        </div>
      </aside>
    </div>
  );
}

function PortfolioCard({ project }) {
  const { showToast } = useRole();
  const publish = usePublishProject();
  const remove = useDeleteProject();
  const isDraft = project.status === "draft";
  const busy = publish.isPending || remove.isPending;

  const onPublish = () =>
    publish.mutate(project.id, {
      onSuccess: () => showToast(`"${project.title}" is live on Discover`),
      onError: (e) => showToast(e.message),
    });

  const onDelete = () => {
    if (!window.confirm(`Delete "${project.title}"? Its images are deleted too. This can't be undone.`)) return;
    remove.mutate(project.id, {
      onSuccess: () => showToast("Project deleted"),
      onError: (e) => showToast(e.message),
    });
  };

  return (
    <div className={`card overflow-hidden ${busy ? "opacity-60" : ""}`}>
      <div className="relative">
        <Cover gradient={project.cover} image={project.coverImage} alt={project.title} className="h-48 w-full" />
        <span
          className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${
            isDraft ? "bg-sand text-ink" : "bg-teal text-white"
          }`}
        >
          {isDraft ? "Draft" : "Published"}
        </span>
      </div>
      <div className="p-5">
        <h3 className="text-[17px] font-semibold leading-snug text-ink">{project.title}</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {project.fields.map((f) => (
            <FieldTag key={f} field={f} size="sm" />
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
          <span className="flex items-center gap-3 text-sm text-muted">
            <span className="flex items-center gap-1">
              <Images size={14} /> {project.media.length}
            </span>
            {!isDraft && (
              <>
                <span className="flex items-center gap-1">
                  <Eye size={14} /> {project.views}
                </span>
                <span className="flex items-center gap-1">
                  <Heart size={14} /> {project.appreciations}
                </span>
              </>
            )}
          </span>
          <span className="flex items-center gap-2">
            {isDraft && (
              <button
                onClick={onPublish}
                disabled={busy || project.media.length === 0}
                title={project.media.length === 0 ? "Add an image first" : undefined}
                className="btn-teal px-4 py-1.5 disabled:opacity-50"
              >
                Publish
              </button>
            )}
            <button
              onClick={onDelete}
              disabled={busy}
              className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-clay/10 hover:text-clay"
              aria-label={`Delete ${project.title}`}
            >
              <Trash2 size={16} />
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }) {
  return (
    <div>
      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
        <Icon size={12} /> {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
    </div>
  );
}
