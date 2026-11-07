// Duotone gradient "cover" used for project thumbnails. A faint grid +
// the project's primary field keep it reading as intentional artwork
// rather than a missing image.
export default function Cover({ gradient, label, className = "", style = {} }) {
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ background: gradient || "linear-gradient(135deg,#E4EEEC,#9FC3BD)", ...style }}
    >
      <div
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg,#fff 1px, transparent 1px)",
          backgroundSize: "26px 26px",
        }}
      />
      {label && (
        <span className="absolute bottom-3 left-3 rounded-full bg-black/25 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-white backdrop-blur-sm">
          {label}
        </span>
      )}
    </div>
  );
}
