import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Briefcase,
  Sparkles,
  Bookmark,
  ScanLine,
  ChevronDown,
  Timer,
  Search,
} from "lucide-react";
import CandidateCard from "../../components/CandidateCard.jsx";
import CandidateModal from "../../components/CandidateModal.jsx";
import { designers, roles } from "../../data/seed.js";
import { matchScore } from "../../lib/match.js";

const AUTO_SCREENED = designers.length + 1; // 6 designers + your own portfolio

export default function Dashboard() {
  const navigate = useNavigate();
  const [roleId, setRoleId] = useState(roles[0].id);
  const [active, setActive] = useState(null);
  const role = roles.find((r) => r.id === roleId);

  const ranked = useMemo(
    () =>
      [...designers]
        .map((d) => ({ d, score: matchScore(d, role) }))
        .sort((a, b) => b.score - a.score),
    [role]
  );

  const cleared = ranked.filter((r) => r.score >= 70).length;
  const strong = ranked.filter((r) => r.score >= 85).length;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Hiring desk</p>
            <h1 className="page-title mt-1">Dashboard</h1>
            <p className="page-sub">
              Portfolios screened against your brief before you've opened a single one.
            </p>
          </div>
          <div className="mt-2 text-right">
            <p className="eyebrow">Scoring against</p>
            <div className="relative mt-2">
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="appearance-none rounded-xl border border-line bg-white py-2.5 pl-4 pr-10 text-[15px] font-medium text-ink outline-none focus:border-teal"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} · {r.company}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile icon={Briefcase} label="Open roles" value={roles.length} sub="Live briefs on Folio" />
          <StatTile icon={Sparkles} label="Strong matches" value={strong} sub={`Top fits for ${role.title}`} />
          <StatTile icon={Bookmark} label="Shortlisted" value={0} sub="Candidates you've saved" />
          <StatTile icon={ScanLine} label="Portfolios auto-screened" value={AUTO_SCREENED} sub="Categorised from their work" />
        </div>

        <div className="mt-8 flex items-center justify-between">
          <h2 className="text-[22px] font-bold text-ink">Top matches</h2>
          <span className="text-sm text-muted">
            {role.title} · {role.location}
          </span>
        </div>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          {ranked.map(({ d }) => (
            <CandidateCard key={d.id} designer={d} role={role} onOpen={setActive} />
          ))}
        </div>
      </div>

      {/* Right rail — stays put while the middle column scrolls */}
      <aside className="space-y-5 lg:sticky lg:top-0 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <div className="card p-5">
          <h3 className="text-[15px] font-semibold text-ink">Hiring pipeline</h3>
          <p className="mt-1 text-sm text-muted">How this brief is narrowing down right now.</p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-sand/25 px-2.5 py-1 text-xs font-semibold text-clay">
            <Timer size={12} /> ≈ 2h of screening saved
          </span>
          <div className="mt-5 space-y-4">
            <FunnelRow label="Sourced" value={AUTO_SCREENED} total={AUTO_SCREENED} />
            <FunnelRow label="Cleared screening" value={cleared} total={AUTO_SCREENED} />
            <FunnelRow label="Shortlisted" value={0} total={AUTO_SCREENED} />
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-[15px] font-semibold text-ink">How this works</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Every portfolio is tagged by creative field the moment it's published. Folio compares
            that mix to the fields in your brief, weights it by how much of their practice each field
            represents, and describes the fit in plain language.
          </p>
          <button
            onClick={() => navigate("/talent")}
            className="btn-outline mt-4 w-full"
          >
            <Search size={15} /> Search by the work
          </button>
        </div>
      </aside>

      <CandidateModal designer={active} role={role} onClose={() => setActive(null)} />
    </div>
  );
}

function StatTile({ icon: Icon, label, value, sub }) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <p className="eyebrow">{label}</p>
        <Icon size={18} className="text-teal" />
      </div>
      <p className="mt-3 text-[34px] font-extrabold leading-none text-ink">{value}</p>
      <p className="mt-3 text-xs text-muted">{sub}</p>
    </div>
  );
}

function FunnelRow({ label, value, total }) {
  const pct = total ? Math.max(6, (value / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-body">{label}</span>
        <span className="font-semibold text-ink">{value}</span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-cloud">
        <div className="h-full rounded-full bg-teal" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
