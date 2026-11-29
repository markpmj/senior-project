// Application statuses: labels and colours shared by the designer's
// Applications page and the recruiter's Applicants page.

export const STATUS_LABEL = {
  applied: "Applied",
  viewed: "Viewed",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
  rejected: "Not selected",
  withdrawn: "Withdrawn",
};

/** Tailwind classes for the status pill. */
export const STATUS_STYLE = {
  applied: "bg-cloud text-body",
  viewed: "bg-teal-wash text-teal",
  interview: "bg-teal text-white",
  offer: "bg-sand/40 text-clay",
  hired: "bg-teal text-white",
  rejected: "bg-cloud text-muted",
  withdrawn: "bg-cloud text-muted",
};

/** What a recruiter can move an application to, in pipeline order. */
export const RECRUITER_STATUSES = ["viewed", "interview", "offer", "hired", "rejected"];

export function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
