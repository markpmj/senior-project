import { useState } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import JobCard from "../../components/JobCard.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { useJobs } from "../../api/hooks.ts";

const CHIPS = [
  { label: "Best match", filter: "all" },
  { label: "Full-time", filter: "full_time" },
  { label: "Freelance", filter: "freelance" },
  { label: "Remote", filter: "remote" },
];

export default function FindJobs() {
  const [filter, setFilter] = useState("all");
  const jobs = useJobs(filter);

  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">Scored against your portfolio</p>
      <h1 className="page-title mt-1">Find Jobs</h1>
      <p className="page-sub">
        Every brief is scored against the tags on your work — not your job title.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {CHIPS.map((c) => (
          <button
            key={c.filter}
            onClick={() => setFilter(c.filter)}
            className={`pill-btn ${
              filter === c.filter
                ? "bg-teal text-white"
                : "bg-white text-body border border-line hover:border-teal/40"
            }`}
          >
            {c.label}
          </button>
        ))}
        <button className="pill-btn ml-1 border border-line bg-white text-body">
          <MapPin size={14} /> Anywhere in Thailand <ChevronDown size={14} />
        </button>
      </div>

      <div className="mt-6 space-y-5">
        {jobs.isPending ? (
          <LoadingBlock />
        ) : jobs.isError ? (
          <ErrorBlock error={jobs.error} onRetry={jobs.refetch} />
        ) : (
          jobs.data.map((r) => <JobCard key={r.id} role={r} />)
        )}
      </div>
    </div>
  );
}
