import { useState } from "react";
import { Upload, ImagePlus, Sparkles } from "lucide-react";
import Modal from "./Modal.jsx";
import { FIELDS, FIELD_STYLE } from "../lib/fields.js";
import { useRole } from "../context/RoleContext.jsx";

// "Add a project" form — mirrors the live upload modal.
export default function AddProjectModal({ open, onClose }) {
  const { showToast } = useRole();
  const [selected, setSelected] = useState([]);

  const toggle = (f) =>
    setSelected((s) => (s.includes(f) ? s.filter((x) => x !== f) : [...s, f]));

  const publish = () => {
    onClose();
    showToast("Project published — Folio will start matching you tonight");
    setSelected([]);
  };

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-2xl">
      <div className="p-8 pt-7">
        <h2 className="text-[24px] font-extrabold tracking-tight text-ink">Add a project</h2>
        <p className="mt-1 text-[15px] text-muted">
          Show the work. Tag it and Folio does the matching.
        </p>

        <label className="mt-6 block text-sm font-semibold text-ink">Project title</label>
        <input className="input mt-2" placeholder="Mango Chili — packaging system" />

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-ink">Project media</p>
            <button className="mt-2 flex h-24 w-full flex-col items-center justify-center rounded-card border border-dashed border-line bg-white text-teal transition hover:border-teal/50">
              <Upload size={20} />
              <span className="mt-1 text-sm font-medium">Upload image or video</span>
              <span className="text-[11px] text-muted">
                stored publicly — anyone with the link can open them
              </span>
            </button>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">Cover image (optional)</p>
            <button className="mt-2 flex h-24 w-full flex-col items-center justify-center rounded-card border border-dashed border-line bg-white text-teal transition hover:border-teal/50">
              <ImagePlus size={20} />
              <span className="mt-1 text-sm font-medium">Add a cover</span>
              <span className="text-[11px] text-muted">shown in the feed</span>
            </button>
          </div>
        </div>

        <label className="mt-5 block text-sm font-semibold text-ink">What was the brief?</label>
        <textarea
          className="input mt-2 h-24 resize-none"
          placeholder="A warm, spice-forward identity for a Bangkok sauce maker — labels, cartons and a shopfront system."
        />

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-semibold text-ink">Your role on it</label>
            <input className="input mt-2" placeholder="Art direction" />
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink">Tools</label>
            <input className="input mt-2" placeholder="Illustrator, Photoshop, Figma" />
          </div>
        </div>

        <label className="mt-5 block text-sm font-semibold text-ink">Project link</label>
        <input className="input mt-2" placeholder="https://" />

        <div className="mt-6 flex items-center justify-between">
          <p className="text-sm font-semibold text-ink">Creative fields</p>
          <span className="text-xs text-muted">this is what we match on</span>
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
        <button className="mt-3 flex items-center gap-2 text-sm font-medium text-teal">
          <Sparkles size={14} /> Let Folio suggest more fields
        </button>

        <div className="mt-7 flex items-center justify-end gap-3 border-t border-line pt-5">
          <button onClick={onClose} className="px-4 py-2 text-sm font-semibold text-muted hover:text-ink">
            Cancel
          </button>
          <button onClick={publish} className="btn-teal">
            Publish project
          </button>
        </div>
      </div>
    </Modal>
  );
}
