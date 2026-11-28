import { useState } from "react";
import Modal from "./Modal.jsx";
import { FIELDS, FIELD_STYLE } from "../lib/fields.js";
import { useRole } from "../context/RoleContext.jsx";

// "Post a role" brief builder — mirrors the recruiter new-role modal.
export default function PostRoleModal({ open, onClose }) {
  const { showToast } = useRole();
  const [selected, setSelected] = useState([]);
  const [remote, setRemote] = useState(false);

  const toggle = (f) =>
    setSelected((s) => (s.includes(f) ? s.filter((x) => x !== f) : [...s, f]));

  const post = () => {
    onClose();
    showToast("Role posted — Folio is screening portfolios now");
    setSelected([]);
    setRemote(false);
  };

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-2xl">
      <div className="p-8 pt-7">
        <h2 className="text-[24px] font-extrabold tracking-tight text-ink">Post a role</h2>
        <p className="mt-1 text-[15px] text-muted">
          Describe the work you need. Folio scores every portfolio against it.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-semibold text-ink">Company</label>
            <input className="input mt-2" placeholder="Siam Kitchen Co." />
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink">Role title</label>
            <input className="input mt-2" placeholder="Packaging designer" />
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-semibold text-ink">Type</label>
            <select className="input mt-2">
              <option>Full-time</option>
              <option>Freelance</option>
              <option>Contract</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink">Location</label>
            <select className="input mt-2">
              <option>Bangkok</option>
              <option>Chiang Mai</option>
              <option>Khon Kaen</option>
              <option>Remote (Thailand)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink">Salary range</label>
            <input className="input mt-2" placeholder="฿45,000 – 65,000" />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between rounded-card bg-teal-wash/60 px-5 py-4">
          <div>
            <p className="text-sm font-semibold text-teal">Remote-friendly</p>
            <p className="text-sm text-body">Designers working anywhere in Thailand can apply.</p>
          </div>
          <button
            onClick={() => setRemote((r) => !r)}
            className={`relative h-6 w-11 rounded-full transition ${
              remote ? "bg-teal" : "bg-line"
            }`}
            aria-label="Toggle remote"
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
          <span className="text-xs text-muted">what we match portfolios on</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {FIELDS.map((f) => {
            const on = selected.includes(f);
            const s = FIELD_STYLE[f];
            return (
              <button
                key={f}
                onClick={() => toggle(f)}
                className="rounded-full border px-4 py-1.5 text-sm font-medium transition"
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

        <label className="mt-6 block text-sm font-semibold text-ink">The brief</label>
        <textarea
          className="input mt-2 h-28 resize-none"
          placeholder="What the work is, who it's for, and what good looks like."
        />

        <div className="mt-7 flex items-center justify-end gap-3 border-t border-line pt-5">
          <button onClick={onClose} className="px-4 py-2 text-sm font-semibold text-muted hover:text-ink">
            Cancel
          </button>
          <button onClick={post} className="btn-teal">
            Post role
          </button>
        </div>
      </div>
    </Modal>
  );
}
