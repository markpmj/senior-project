import { useEffect, useRef } from "react";
import { X } from "lucide-react";

// Generic centered modal with a scrollable body and a backdrop.
//
// The backdrop is the overlay itself: a press closes the modal only when it
// starts on the overlay (not inside the dialog). This replaces an earlier
// full-screen backdrop <button> that was stacked *above* the dialog and
// swallowed every click on the form fields.
export default function Modal({ open, onClose, children, maxWidth = "max-w-2xl", label }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onCloseRef.current();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 py-10 animate-fade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="modal-overlay"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`relative w-full ${maxWidth} rounded-[20px] bg-cloud shadow-pop animate-pop`}
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 z-10 grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-black/5 hover:text-ink"
          aria-label="Close"
        >
          <X size={18} />
        </button>
        {children}
      </div>
    </div>
  );
}
