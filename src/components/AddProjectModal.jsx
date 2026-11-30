import { useEffect, useRef, useState } from "react";
import { ImagePlus, Sparkles, Star, X } from "lucide-react";
import Modal from "./Modal.jsx";
import { FIELDS, FIELD_STYLE } from "../lib/fields.js";
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGES_PER_PROJECT, imageProblem } from "../lib/images.ts";
import { useRole } from "../context/RoleContext.jsx";
import { usePublishNewProject } from "../api/hooks.ts";

const MAX_FIELDS = 5;

const EMPTY = { title: "", description: "", role: "", tools: "", linkUrl: "" };

function stepLabel(step) {
  if (!step) return "Publish project";
  if (step.stage === "creating") return "Saving project…";
  if (step.stage === "uploading") return `Uploading image ${step.done + 1} of ${step.total}…`;
  return "Publishing…";
}

// "Add a project": details + images + creative fields → create, upload, publish.
export default function AddProjectModal({ open, onClose }) {
  const { showToast } = useRole();
  const [form, setForm] = useState(EMPTY);
  const [fields, setFields] = useState([]);
  const [images, setImages] = useState([]); // { file, url }
  const [coverIndex, setCoverIndex] = useState(0);
  const [problems, setProblems] = useState([]);
  const [step, setStep] = useState(null);
  const fileInput = useRef(null);
  const publish = usePublishNewProject(setStep);

  // Free the preview URLs when images are removed or the modal unmounts.
  const imagesRef = useRef(images);
  imagesRef.current = images;
  useEffect(() => () => imagesRef.current.forEach((img) => URL.revokeObjectURL(img.url)), []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const toggleField = (f) =>
    setFields((s) => (s.includes(f) ? s.filter((x) => x !== f) : s.length < MAX_FIELDS ? [...s, f] : s));

  function addFiles(fileList) {
    const files = [...fileList];
    const bad = files.map(imageProblem).filter(Boolean);
    const good = files.filter((f) => !imageProblem(f));
    const room = MAX_IMAGES_PER_PROJECT - images.length;
    if (good.length > room) bad.push(`A project can have at most ${MAX_IMAGES_PER_PROJECT} images.`);
    setProblems(bad);
    setImages((list) => [
      ...list,
      ...good.slice(0, Math.max(room, 0)).map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
  }

  function removeImage(index) {
    URL.revokeObjectURL(images[index].url);
    setImages((list) => list.filter((_, i) => i !== index));
    setCoverIndex((c) => (index === c ? 0 : index < c ? c - 1 : c));
  }

  function reset() {
    images.forEach((img) => URL.revokeObjectURL(img.url));
    setForm(EMPTY);
    setFields([]);
    setImages([]);
    setCoverIndex(0);
    setProblems([]);
    setStep(null);
    publish.reset();
  }

  function close() {
    if (publish.isPending) return; // don't abandon an upload half-way
    reset();
    onClose();
  }

  // The project exists as a draft: publishing again would create a duplicate.
  const savedAsDraft = publish.error?.name === "SavedAsDraftError";

  const missing = [
    !form.title.trim() && "a title",
    images.length === 0 && "at least one image",
    fields.length === 0 && "at least one creative field",
  ].filter(Boolean);

  function submit(e) {
    e.preventDefault();
    if (missing.length) return;
    publish.mutate(
      {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        role: form.role.trim() || undefined,
        tools: form.tools.split(",").map((t) => t.trim()).filter(Boolean),
        linkUrl: form.linkUrl.trim() || undefined,
        fields,
        images: images.map((img) => img.file),
        coverIndex,
      },
      {
        onSuccess: (project) => {
          showToast(`"${project.title}" is live on Discover`);
          reset();
          onClose();
        },
        onError: () => setStep(null),
      },
    );
  }

  return (
    <Modal open={open} onClose={close} maxWidth="max-w-2xl" label="Add a project">
      <form onSubmit={submit} className="p-8 pt-7">
        <h2 className="text-[24px] font-extrabold tracking-tight text-ink">Add a project</h2>
        <p className="mt-1 text-[15px] text-muted">Show the work. Tag it and KANSO does the matching.</p>

        <label htmlFor="project-title" className="mt-6 block text-sm font-semibold text-ink">
          Project title
        </label>
        <input
          id="project-title"
          className="input mt-2"
          required
          maxLength={120}
          placeholder="Mango Chili — packaging system"
          value={form.title}
          onChange={set("title")}
        />

        <div className="mt-5 flex items-center justify-between">
          <p className="text-sm font-semibold text-ink">Images</p>
          <span className="text-xs text-muted">
            JPG, PNG or WebP · up to 10 MB · {images.length}/{MAX_IMAGES_PER_PROJECT}
          </span>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES}
          multiple
          className="hidden"
          aria-label="Choose images"
          onChange={(e) => {
            addFiles(e.target.files ?? []);
            e.target.value = "";
          }}
        />
        <div className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {images.map((img, i) => (
            <div key={img.url} className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-white">
              <img src={img.url} alt={img.file.name} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setCoverIndex(i)}
                className={`absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  i === coverIndex ? "bg-teal text-white" : "bg-black/40 text-white opacity-0 group-hover:opacity-100"
                }`}
                aria-label={i === coverIndex ? "Cover image" : `Make ${img.file.name} the cover`}
              >
                <Star size={10} /> {i === coverIndex ? "Cover" : "Set cover"}
              </button>
              <button
                type="button"
                onClick={() => removeImage(i)}
                className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/40 text-white"
                aria-label={`Remove ${img.file.name}`}
              >
                <X size={13} />
              </button>
            </div>
          ))}
          {images.length < MAX_IMAGES_PER_PROJECT && (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl border border-dashed border-line bg-white text-teal transition hover:border-teal/50"
            >
              <ImagePlus size={20} />
              <span className="mt-1 text-xs font-medium">Add images</span>
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] text-muted">
          Images are public — anyone with the link can open them. The cover is shown in the feed.
        </p>
        {problems.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-xs text-clay" role="alert">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}

        <label htmlFor="project-brief" className="mt-5 block text-sm font-semibold text-ink">
          What was the brief?
        </label>
        <textarea
          id="project-brief"
          className="input mt-2 h-24 resize-none"
          maxLength={4000}
          placeholder="A warm, spice-forward identity for a Bangkok sauce maker — labels, cartons and a shopfront system."
          value={form.description}
          onChange={set("description")}
        />

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="project-role" className="block text-sm font-semibold text-ink">
              Your role on it
            </label>
            <input id="project-role" className="input mt-2" maxLength={120} placeholder="Art direction" value={form.role} onChange={set("role")} />
          </div>
          <div>
            <label htmlFor="project-tools" className="block text-sm font-semibold text-ink">
              Tools
            </label>
            <input
              id="project-tools"
              className="input mt-2"
              placeholder="Illustrator, Photoshop, Figma"
              value={form.tools}
              onChange={set("tools")}
            />
          </div>
        </div>

        <label htmlFor="project-link" className="mt-5 block text-sm font-semibold text-ink">
          Project link
        </label>
        <input
          id="project-link"
          type="url"
          className="input mt-2"
          placeholder="https://"
          value={form.linkUrl}
          onChange={set("linkUrl")}
        />

        <div className="mt-6 flex items-center justify-between">
          <p className="text-sm font-semibold text-ink">Creative fields</p>
          <span className="text-xs text-muted">
            this is what we match on · {fields.length}/{MAX_FIELDS}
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
        <button
          type="button"
          onClick={() => showToast("AI field suggestions arrive in a later phase")}
          className="mt-3 flex items-center gap-2 text-sm font-medium text-muted"
        >
          <Sparkles size={14} /> Let KANSO suggest more fields (coming soon)
        </button>

        {publish.error && (
          <p role="alert" className="mt-5 rounded-xl border border-clay/30 bg-clay/10 px-4 py-3 text-sm text-clay">
            {publish.error.message}
          </p>
        )}

        <div className="mt-7 flex items-center justify-between gap-3 border-t border-line pt-5">
          <p className="text-xs text-muted">{missing.length ? `Add ${missing.join(", ")} to publish.` : ""}</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={close}
              disabled={publish.isPending}
              className="px-4 py-2 text-sm font-semibold text-muted hover:text-ink disabled:opacity-50"
            >
              Cancel
            </button>
            {savedAsDraft ? (
              <button type="button" onClick={close} className="btn-teal">
                Close
              </button>
            ) : (
              <button
                type="submit"
                disabled={missing.length > 0 || publish.isPending}
                className="btn-teal disabled:opacity-50"
              >
                {stepLabel(step)}
              </button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
