// Small initial-avatar. Thai initials sit on a soft teal-wash disc.
const PALETTE = [
  { bg: "#E4EEEC", fg: "#15716B" },
  { bg: "#F7E7DB", fg: "#C8653F" },
  { bg: "#ECE7F4", fg: "#6B5AA3" },
  { bg: "#E2EFE6", fg: "#3C8A5B" },
  { bg: "#F7E2E6", fg: "#B0566B" },
  { bg: "#F6EAD6", fg: "#B07B2E" },
];

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

export default function Avatar({ initials, seed = "", size = 40, className = "" }) {
  const c = PALETTE[hash(seed || initials) % PALETTE.length];
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-semibold thai ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: c.bg,
        color: c.fg,
        fontSize: size * 0.34,
      }}
    >
      {initials}
    </span>
  );
}
