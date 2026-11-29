import { useState } from "react";
import Modal from "./Modal.jsx";
import { useRole } from "../context/RoleContext.jsx";
import { useApplyToRole } from "../api/hooks.ts";

const MAX_NOTE = 500;

// "Apply to <role>": confirm, with an optional short note to the recruiter.
export default function ApplyModal({ role, onClose }) {
  const { showToast } = useRole();
  const [note, setNote] = useState("");
  const apply = useApplyToRole();
  if (!role) return null;

  const close = () => {
    if (apply.isPending) return;
    setNote("");
    apply.reset();
    onClose();
  };

  const submit = (e) => {
    e.preventDefault();
    apply.mutate(
      { roleId: role.id, note },
      {
        onSuccess: () => {
          showToast(`Applied to ${role.title} — follow it in Applications`);
          setNote("");
          onClose();
        },
      },
    );
  };

  return (
    <Modal open onClose={close} maxWidth="max-w-lg" label={`Apply to ${role.title}`}>
      <form onSubmit={submit} className="p-8 pt-7">
        <h2 className="text-[22px] font-extrabold tracking-tight text-ink">
          Apply to {role.title}
        </h2>
        <p className="mt-1 text-[15px] text-muted">
          {role.company} sees your profile, your published work and how well it fits the brief.
        </p>

        <label htmlFor="apply-note" className="mt-6 block text-sm font-semibold text-ink">
          A note to the recruiter <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id="apply-note"
          className="input mt-2 h-28 resize-none"
          maxLength={MAX_NOTE}
          placeholder="Why this brief, or the project they should look at first."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <p className="mt-1 text-right text-xs text-muted">
          {note.length}/{MAX_NOTE}
        </p>

        {apply.error && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-clay/30 bg-clay/10 px-4 py-3 text-sm text-clay"
          >
            {apply.error.message}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-line pt-5">
          <button
            type="button"
            onClick={close}
            disabled={apply.isPending}
            className="px-4 py-2 text-sm font-semibold text-muted hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button type="submit" disabled={apply.isPending} className="btn-teal disabled:opacity-50">
            {apply.isPending ? "Applying…" : "Send application"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
