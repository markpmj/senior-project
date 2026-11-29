import { STATUS_LABEL, formatDate } from "../lib/applications.js";

// Every status change of an application, oldest first.
export default function ApplicationTimeline({ events }) {
  if (!events?.length) return null;
  return (
    <ol className="relative space-y-3 border-l border-line pl-5" aria-label="Application history">
      {events.map((e, i) => {
        const latest = i === events.length - 1;
        return (
          <li key={`${e.to}-${e.at}`} className="relative">
            <span
              className={`absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-white ${
                latest ? "bg-teal" : "bg-line"
              }`}
            />
            <p className={`text-sm ${latest ? "font-semibold text-ink" : "text-body"}`}>
              {STATUS_LABEL[e.to] ?? e.to}
            </p>
            <p className="text-xs text-muted">{formatDate(e.at)}</p>
          </li>
        );
      })}
    </ol>
  );
}
