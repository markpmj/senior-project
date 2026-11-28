import { useDeferredValue, useState } from "react";
import { SlidersHorizontal, Search, ChevronDown } from "lucide-react";
import CandidateCard from "../../components/CandidateCard.jsx";
import CandidateModal from "../../components/CandidateModal.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { FIELDS } from "../../lib/fields.js";
import { useMyRoles, useTalent } from "../../api/hooks.ts";

const ALL = "All fields";
const CHIPS = [ALL, ...FIELDS];

export default function SearchTalent() {
  const { data: roles = [] } = useMyRoles();
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [field, setField] = useState(ALL);
  const [openOnly, setOpenOnly] = useState(false);
  const [highOnly, setHighOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState(null);
  const deferredQuery = useDeferredValue(query);

  const roleId = selectedRoleId ?? roles[0]?.id;
  const role = roles.find((r) => r.id === roleId);
  const talent = useTalent(
    roleId
      ? {
          roleId,
          field: field === ALL ? null : field,
          openOnly,
          minScore: highOnly ? 80 : undefined,
          q: deferredQuery,
        }
      : null,
  );
  const results = talent.data ?? [];
  const activeCandidate = results.find((c) => c.designer.id === activeId) ?? null;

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
              aria-label="Search talent"
            />
          </div>
          <Select
            value={roleId ?? ""}
            onChange={setSelectedRoleId}
            label="Score against role"
            options={roles.map((r) => ({ value: r.id, label: `${r.title} · ${r.company}` }))}
          />
          <Select
            value="anywhere"
            onChange={() => {}}
            label="Location"
            options={[{ value: "anywhere", label: "Anywhere" }]}
          />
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

      {talent.isError ? (
        <div className="mt-6">
          <ErrorBlock error={talent.error} onRetry={talent.refetch} />
        </div>
      ) : !talent.data ? (
        <div className="mt-6">
          <LoadingBlock />
        </div>
      ) : (
        <>
          <p className="mt-6 text-sm text-muted">
            {results.length} designers, ranked by portfolio fit against {role?.title}.
          </p>
          <div className="mt-4 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {results.map((c) => (
              <CandidateCard
                key={c.designer.id}
                candidate={c}
                roleId={roleId}
                onOpen={(cand) => setActiveId(cand.designer.id)}
                activeField={field === ALL ? null : field}
              />
            ))}
          </div>
        </>
      )}

      <CandidateModal
        candidate={activeCandidate}
        roleId={roleId}
        onClose={() => setActiveId(null)}
      />
    </div>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`pill-btn ${
        active ? "bg-teal text-white" : "bg-white text-body border border-line hover:border-teal/40"
      }`}
    >
      {children}
    </button>
  );
}

function Select({ value, onChange, options, label }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="h-full appearance-none rounded-xl border border-line bg-white py-3 pl-4 pr-10 text-[15px] text-ink outline-none focus:border-teal"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={16}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
      />
    </div>
  );
}
