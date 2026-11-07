import { useState } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import JobCard from "../../components/JobCard.jsx";
import { roles } from "../../data/seed.js";

const CHIPS = ["Best match", "Full-time", "Freelance", "Remote"];

export default function FindJobs() {
  const [chip, setChip] = useState("Best match");

  const shown = roles.filter((r) => {
    if (chip === "Full-time") return r.employmentType === "Full-time";
    if (chip === "Freelance") return r.employmentType === "Freelance";
    if (chip === "Remote") return r.remote;
    return true;
  });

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
            key={c}
            onClick={() => setChip(c)}
            className={`pill-btn ${
              chip === c
                ? "bg-teal text-white"
                : "bg-white text-body border border-line hover:border-teal/40"
            }`}
          >
            {c}
          </button>
        ))}
        <button className="pill-btn ml-1 border border-line bg-white text-body">
          <MapPin size={14} /> Anywhere in Thailand <ChevronDown size={14} />
        </button>
      </div>

      <div className="mt-6 space-y-5">
        {shown.map((r) => (
          <JobCard key={r.id} role={r} hasPortfolio={false} />
        ))}
      </div>
    </div>
  );
}
