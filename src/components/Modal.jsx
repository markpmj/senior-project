import { useEffect } from "react";
import { X } from "lucide-react";

// Generic centered modal with a scrollable body and a backdrop.
export default function Modal({ open, onClose, children, maxWidth = "max-w-2xl" }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 py-10 animate-fade">
      <div
        className={`relative w-full ${maxWidth} rounded-[20px] bg-cloud shadow-pop animate-pop`}
        onClick={(e) => e.stopPropagation()}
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
      <button className="fixed inset-0 -z-0 cursor-default" onClick={onClose} aria-hidden />
    </div>
  );
}
