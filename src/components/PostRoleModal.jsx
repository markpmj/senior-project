import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Modal from "./Modal.jsx";
import { FIELDS, FIELD_STYLE } from "../lib/fields.js";
import { formatSalary } from "../lib/match.js";
import { useRole } from "../context/RoleContext.jsx";
import { useCreateRole, useMe } from "../api/hooks.ts";

const MAX_FIELDS = 5;
const LOCATIONS = ["Bangkok", "Chiang Mai", "Khon Kaen", "Phuket", "Remote (Thailand)"];
const TYPES = [
  { value: "full_time", label: "Full-time" },
  { value: "contract", label: "Contract" },
  { value: "freelance", label: "Freelance" },
];
const UNITS = [
  { value: "month", label: "per month" },
  { value: "day", label: "per day" },
  { value: "project", label: "per project" },
];

const EMPTY = {
  companyId: "",
  title: "",
  employmentType: "full_time",
  location: "Bangkok",
  salaryMin: "",
  salaryMax: "",
  salaryUnit: "month",
  brief: "",
};

/** "45,000" / "45000" / "" → 45000 / null; NaN when it isn't a whole number. */
function readBaht(text) {
  const clean = text.replace(/[,\s฿]/g, "");
  if (!clean) return null;
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
}

// "Post a role": the brief KANSO scores every portfolio against.
export default function PostRoleModal({ open, onClose }) {
  const { showToast } = useRole();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const companies = me?.companies ?? [];
  const [form, setForm] = useState(EMPTY);
  const [fields, setFields] = useState([]);
  const [remote, setRemote] = useState(false);
  const create = useCreateRole();

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const toggleField = (f) =>
    setFields((s) =>
      s.includes(f) ? s.filter((x) => x !== f) : s.length < MAX_FIELDS ? [...s, f] : s,
    );

  function reset() {
    setForm(EMPTY);
    setFields([]);
    setRemote(false);
    create.reset();
  }

  function close() {
    if (create.isPending) return;
    reset();
    onClose();
  }

  const min = readBaht(form.salaryMin);
  const max = readBaht(form.salaryMax);
  const salaryProblem =
    Number.isNaN(min) || Number.isNaN(max)
      ? "Salary must be a whole number of baht."
      : min !== null && max !== null && max < min
        ? "The maximum is below the minimum."
        : null;
  const chooseCompany = companies.length > 1;

  const missing = [
    chooseCompany && !form.companyId && "the hiring company",
    !form.title.trim() && "a role title",
    !form.location.trim() && "a location",
    fields.length === 0 && "at least one creative field",
  ].filter(Boolean);

  function submit(e) {
    e.preventDefault();
    if (missing.length || salaryProblem) return;
    create.mutate(
      {
        companyId: chooseCompany ? form.companyId : undefined,
        title: form.title.trim(),
        employmentType: form.employmentType,
        location: form.location.trim(),
        remote,
        salaryMin: min,
        salaryMax: max,
        salaryUnit: form.salaryUnit,
        fields,
        brief: form.brief.trim() || undefined,
      },
      {
        onSuccess: (role) => {
          showToast(
            `"${role.title}" is live — ${role.screened} portfolio${role.screened === 1 ? "" : "s"} cleared screening`,
          );
          reset();
          onClose();
          navigate(`/dashboard?roleId=${encodeURIComponent(role.id)}`);
        },
      },
    );
  }

  return (
    <Modal open={open} onClose={close} maxWidth="max-w-2xl" label="Post a role">
      <form onSubmit={submit} className="p-8 pt-7">
        <h2 className="text-[24px] font-extrabold tracking-tight text-ink">Post a role</h2>
        <p className="mt-1 text-[15px] text-muted">
          Describe the work you need. KANSO scores every portfolio against it.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="role-company" className="block text-sm font-semibold text-ink">
              Company
            </label>
            {chooseCompany ? (
              <select
                id="role-company"
                className="input mt-2"
                required
                value={form.companyId}
                onChange={set("companyId")}
              >
                <option value="">Choose…</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="role-company"
                className="input mt-2 bg-cloud/60"
                readOnly
                value={companies[0]?.name ?? ""}
              />
            )}
          </div>
          <div>
            <label htmlFor="role-title" className="block text-sm font-semibold text-ink">
              Role title
            </label>
            <input
              id="role-title"
              className="input mt-2"
              required
              maxLength={120}
              placeholder="Packaging designer"
              value={form.title}
              onChange={set("title")}
            />
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="role-type" className="block text-sm font-semibold text-ink">
              Type
            </label>
            <select
              id="role-type"
              className="input mt-2"
              value={form.employmentType}
              onChange={set("employmentType")}
            >
              {TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="role-location" className="block text-sm font-semibold text-ink">
              Location
            </label>
            <input
              id="role-location"
              className="input mt-2"
              required
              maxLength={80}
              list="role-locations"
              value={form.location}
              onChange={set("location")}
            />
            <datalist id="role-locations">
              {LOCATIONS.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
          </div>
        </div>

        <p className="mt-5 text-sm font-semibold text-ink">Salary range (baht, optional)</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <input
            className="input"
            inputMode="numeric"
            placeholder="Min, e.g. 45,000"
            aria-label="Minimum salary"
            value={form.salaryMin}
            onChange={set("salaryMin")}
          />
          <input
            className="input"
            inputMode="numeric"
            placeholder="Max, e.g. 65,000"
            aria-label="Maximum salary"
            value={form.salaryMax}
            onChange={set("salaryMax")}
          />
          <select
            className="input"
            aria-label="Salary per"
            value={form.salaryUnit}
            onChange={set("salaryUnit")}
          >
            {UNITS.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
        </div>
        <p className={`mt-1.5 text-xs ${salaryProblem ? "text-clay" : "text-muted"}`}>
          {salaryProblem ?? `Shown as: ${formatSalary(min, max, form.salaryUnit)}`}
        </p>

        <div className="mt-5 flex items-center justify-between rounded-card bg-teal-wash/60 px-5 py-4">
          <div>
            <p className="text-sm font-semibold text-teal">Remote-friendly</p>
            <p className="text-sm text-body">Designers working anywhere in Thailand can apply.</p>
          </div>
          <button
            type="button"
            onClick={() => setRemote((r) => !r)}
            className={`relative h-6 w-11 rounded-full transition ${remote ? "bg-teal" : "bg-line"}`}
            role="switch"
            aria-checked={remote}
            aria-label="Remote-friendly"
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                remote ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-between">
          <p className="text-sm font-semibold text-ink">Required creative fields</p>
          <span className="text-xs text-muted">
            what we match portfolios on · {fields.length}/{MAX_FIELDS}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {FIELDS.map((f) => {
            const on = fields.includes(f);
            const s = FIELD_STYLE[f];
            return (
              <button
                key={f}
                type="button"
                onClick={() => toggleField(f)}
                aria-pressed={on}
                disabled={!on && fields.length >= MAX_FIELDS}
                className="rounded-full border px-4 py-1.5 text-sm font-medium transition disabled:opacity-40"
                style={
                  on
                    ? { backgroundColor: s.bg, color: s.fg, borderColor: s.fg }
                    : { backgroundColor: "#fff", color: "#38514E", borderColor: "#E4E2DA" }
                }
              >
                {f}
              </button>
            );
          })}
        </div>

        <label htmlFor="role-brief" className="mt-6 block text-sm font-semibold text-ink">
          The brief
        </label>
        <textarea
          id="role-brief"
          className="input mt-2 h-28 resize-none"
          maxLength={2000}
          placeholder="What the work is, who it's for, and what good looks like."
          value={form.brief}
          onChange={set("brief")}
        />

        {create.error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-clay/30 bg-clay/10 px-4 py-3 text-sm text-clay"
          >
            {create.error.message}
          </p>
        )}

        <div className="mt-7 flex items-center justify-between gap-3 border-t border-line pt-5">
          <p className="text-xs text-muted">
            {missing.length ? `Add ${missing.join(", ")} to post.` : ""}
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={close}
              disabled={create.isPending}
              className="px-4 py-2 text-sm font-semibold text-muted hover:text-ink disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={missing.length > 0 || Boolean(salaryProblem) || create.isPending}
              className="btn-teal disabled:opacity-50"
            >
              {create.isPending ? "Posting…" : "Post role"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
