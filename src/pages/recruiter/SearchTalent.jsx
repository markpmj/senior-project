import { useState, useMemo } from "react";
import { SlidersHorizontal, Search, ChevronDown } from "lucide-react";
import CandidateCard from "../../components/CandidateCard.jsx";
import CandidateModal from "../../components/CandidateModal.jsx";
import { designers, roles, FIELDS } from "../../data/seed.js";
import { matchScore } from "../../lib/match.js";

const CHIPS = ["All fields", ...FIELDS];

export default function SearchTalent() {
  const [roleId, setRoleId] = useState(roles[0].id);
  const [field, setField] = useState("All fields");
  const [openOnly, setOpenOnly] = useState(false);
  const [highOnly, setHighOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(null);
  const role = roles.find((r) => r.id === roleId);

  const ranked = useMemo(() => {
    return [...designers]
      .map((d) => ({ d, score: matchScore(d, role) }))
      .filter(({ d, score }) => {
        if (field !== "All fields" && !d.fields.includes(field)) return false;
        if (openOnly && !d.openToWork) return false;
        if (highOnly && score < 80) return false;
        if (query) {
          const hay = `${d.name} ${d.nameEn} ${d.recruiterTitle} ${d.fields.join(" ")}`.toLowerCase();
          if (!hay.includes(query.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => b.score - a.score);
  }, [role, field, openOnly, highOnly, query]);

  return (
    <div>
      <p className="eyebrow">Portfolio-first search</p>
      <h1 className="page-title mt-1">Search Talent</h1>
      <p className="page-sub">
        Describe the work you need — “packaging designer, F&amp;B, warm illustration” — and Folio
        ranks designers by what they actually make.
      </p>

      <div className="card mt-6 p-5">
        <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          <SlidersHorizontal size={13} /> Filters
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="input pl-10"
              placeholder='Search by the work — try "packaging" or "F&B"'
            />
          </div>
          <Select value={roleId} onChange={setRoleId} options={roles.map((r) => ({ value: r.id, label: `${r.title} · ${r.company}` }))} />
          <Select value="anywhere" onChange={() => {}} options={[{ value: "anywhere", label: "Anywhere" }]} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {CHIPS.map((c) => (
            <Chip key={c} active={field === c} onClick={() => setField(c)}>
              {c}
            </Chip>
          ))}
          <Chip active={openOnly} onClick={() => setOpenOnly((v) => !v)}>
            Open to work
          </Chip>
          <Chip active={highOnly} onClick={() => setHighOnly((v) => !v)}>
            Match ≥ 80%
          </Chip>
        </div>
      </div>

      <p className="mt-6 text-sm text-muted">
        {ranked.length} designers, ranked by portfolio fit against {role.title}.
      </p>

      <div className="mt-4 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {ranked.map(({ d }) => (
          <CandidateCard
            key={d.id}
            designer={d}
            role={role}
            onOpen={setActive}
            activeField={field === "All fields" ? null : field}
          />
        ))}
      </div>

      <CandidateModal designer={active} role={role} onClose={() => setActive(null)} />
    </div>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`pill-btn ${
        active ? "bg-teal text-white" : "bg-white text-body border border-line hover:border-teal/40"
      }`}
    >
      {children}
    </button>
  );
}

function Select({ value, onChange, options }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-full appearance-none rounded-xl border border-line bg-white py-3 pl-4 pr-10 text-[15px] text-ink outline-none focus:border-teal"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </div>
  );
}
