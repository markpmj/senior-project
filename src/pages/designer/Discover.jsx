import { useState } from "react";
import { Sparkles, ArrowUpRight, Eye, Heart, TrendingUp } from "lucide-react";
import ProjectCard from "../../components/ProjectCard.jsx";
import ProjectModal from "../../components/ProjectModal.jsx";
import Sparkline from "../../components/Sparkline.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { FIELDS } from "../../lib/fields.js";
import { useFeed, useMatchedForYou } from "../../api/hooks.ts";

const ALL = "All work";
const FILTERS = [ALL, ...FIELDS];

export default function Discover() {
  const [filter, setFilter] = useState(ALL);
  const [active, setActive] = useState(null);
  const feed = useFeed(filter === ALL ? null : filter);
  const { data: matched = [] } = useMatchedForYou();

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <p className="eyebrow">Community</p>
        <h1 className="page-title mt-1">Discover</h1>
        <p className="page-sub">
          Fresh work from Thailand's graphic designers, categorised the moment it lands.
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`pill-btn ${
                filter === f
                  ? "bg-teal text-white"
                  : "bg-white text-body border border-line hover:border-teal/40"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="mt-6">
          {feed.isPending ? (
            <LoadingBlock />
          ) : feed.isError ? (
            <ErrorBlock error={feed.error} onRetry={feed.refetch} />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2">
              {feed.data.map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  onOpen={setActive}
                  activeField={filter === ALL ? null : filter}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right rail — stays put while the middle column scrolls */}
      <aside className="space-y-5 lg:sticky lg:top-0 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-ink">Matched for you</h3>
            <span className="flex items-center gap-1 rounded-full bg-teal-wash px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal">
              <Sparkles size={11} /> AI
            </span>
          </div>
          <div className="mt-4 space-y-4">
            {matched.map((role) => (
              <div key={role.id} className="border-b border-line pb-4 last:border-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink">{role.title}</p>
                    <p className="text-xs text-muted">
                      {role.company} · {role.location}
                    </p>
                  </div>
                  <ArrowUpRight size={15} className="text-muted" />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {role.match?.explanation ?? "Add portfolio work and Folio will explain this match."}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <TrendingUp size={16} className="text-teal" /> Your week
          </h3>
          <div className="mt-4 flex gap-8">
            <div>
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <Eye size={12} /> Views
              </p>
              <p className="mt-1 text-2xl font-bold text-ink">0</p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <Heart size={12} /> Appreciations
              </p>
              <p className="mt-1 text-2xl font-bold text-ink">0</p>
            </div>
          </div>
          <div className="mt-3">
            <Sparkline />
          </div>
        </div>

        <div className="rounded-card border border-dashed border-line bg-white/60 p-5 text-sm text-muted">
          Your profile is empty. Add three projects and Folio can start matching you properly.
        </div>
      </aside>

      <ProjectModal project={active} onClose={() => setActive(null)} />
    </div>
  );
}
