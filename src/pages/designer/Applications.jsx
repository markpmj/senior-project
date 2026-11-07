import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Send } from "lucide-react";

export default function Applications() {
  const [tab, setTab] = useState("Applied");
  const navigate = useNavigate();

  return (
    <div>
      <p className="eyebrow">Your pipeline</p>
      <h1 className="page-title mt-1">Applications</h1>
      <p className="page-sub">
        Follow every application from submitted to interview, and keep the briefs you're saving.
      </p>

      <div className="mt-6 inline-flex rounded-full bg-white p-1 shadow-card">
        {["Applied", "Saved"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition ${
              tab === t ? "bg-teal text-white" : "text-muted hover:text-ink"
            }`}
          >
            {t}
            <span
              className={`rounded-full px-1.5 text-xs ${
                tab === t ? "bg-white/25 text-white" : "text-muted"
              }`}
            >
              0
            </span>
          </button>
        ))}
      </div>

      <div className="card mt-6 flex flex-col items-center justify-center px-6 py-16 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-teal-wash text-teal">
          <Send size={22} />
        </span>
        <h3 className="mt-4 text-[22px] font-bold text-ink">
          {tab === "Applied" ? "No applications yet" : "Nothing saved yet"}
        </h3>
        <p className="mt-2 max-w-md text-[15px] text-muted">
          {tab === "Applied"
            ? "When you apply to a brief it lands here with a live status, so you always know where it stands."
            : "Briefs you save from Find Jobs will collect here for later."}
        </p>
        <button onClick={() => navigate("/jobs")} className="btn-teal mt-6">
          Find matched briefs
        </button>
      </div>
    </div>
  );
}
