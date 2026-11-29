import { STATUS_LABEL, STATUS_STYLE } from "../lib/applications.js";

export default function StatusPill({ status, className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${STATUS_STYLE[status] ?? STATUS_STYLE.applied} ${className}`}
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}
