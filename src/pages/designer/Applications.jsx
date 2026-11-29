import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Send } from "lucide-react";
import JobCard from "../../components/JobCard.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { useMyApplications } from "../../api/hooks.ts";
import { features } from "../../api/index.ts";

const TABS = [
  { key: "applied", label: "Applied" },
  { key: "saved", label: "Saved" },
];

export default function Applications() {
  const [tab, setTab] = useState("applied");
  const navigate = useNavigate();
  const applications = useMyApplications();
  const list = applications.data?.[tab] ?? [];

  if (!features.pipeline) {
    return (
      <div>
        <p className="eyebrow">Your pipeline</p>
        <h1 className="page-title mt-1">Applications</h1>
        <div className="card mt-6 flex flex-col items-center justify-center px-6 py-16 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-teal-wash text-teal">
            <Send size={22} />
          </span>
          <h3 className="mt-4 text-[22px] font-bold text-ink">Applying opens soon</h3>
          <p className="mt-2 max-w-md text-[15px] text-muted">
            You can already see how well every live brief fits your work. Applying, saving briefs
            and tracking each application's status arrive in the next update.
          </p>
          <button onClick={() => navigate("/jobs")} className="btn-teal mt-6">
            Find matched briefs
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="eyebrow">Your pipeline</p>
      <h1 className="page-title mt-1">Applications</h1>
      <p className="page-sub">
        Follow every application from submitted to interview, and keep the briefs you're saving.
      </p>

      <div className="mt-6 inline-flex rounded-full bg-white p-1 shadow-card">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition ${
              tab === t.key ? "bg-teal text-white" : "text-muted hover:text-ink"
            }`}
          >
            {t.label}
            <span
              className={`rounded-full px-1.5 text-xs ${
                tab === t.key ? "bg-white/25 text-white" : "text-muted"
              }`}
            >
              {applications.data?.[t.key].length ?? 0}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-6">
        {applications.isPending ? (
          <LoadingBlock />
        ) : applications.isError ? (
          <ErrorBlock error={applications.error} onRetry={applications.refetch} />
        ) : list.length > 0 ? (
          <div className="mx-auto max-w-3xl space-y-5">
            {list.map((r) => (
              <JobCard key={r.id} role={r} showApplication={tab === "applied"} />
            ))}
          </div>
        ) : (
          <div className="card flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-teal-wash text-teal">
              <Send size={22} />
            </span>
            <h3 className="mt-4 text-[22px] font-bold text-ink">
              {tab === "applied" ? "No applications yet" : "Nothing saved yet"}
            </h3>
            <p className="mt-2 max-w-md text-[15px] text-muted">
              {tab === "applied"
                ? "When you apply to a brief it lands here with a live status, so you always know where it stands."
                : "Briefs you save from Find Jobs will collect here for later."}
            </p>
            <button onClick={() => navigate("/jobs")} className="btn-teal mt-6">
              Find matched briefs
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
