// The creative-field taxonomy KANSO matches portfolios on. This is reference
// data (it will become the `fields` table), not demo content, so UI code may
// import it directly.

// The ten creative fields (order matches the UI).
export const FIELDS = [
  "Branding",
  "Packaging",
  "UI/UX",
  "Illustration",
  "Motion",
  "Editorial",
  "Social",
  "3D",
  "Typography",
  "Art Direction",
];

// Stable codes used by the API and the `fields` table.
export const FIELD_CODES = {
  Branding: "branding",
  Packaging: "packaging",
  "UI/UX": "ui-ux",
  Illustration: "illustration",
  Motion: "motion",
  Editorial: "editorial",
  Social: "social",
  "3D": "3d",
  Typography: "typography",
  "Art Direction": "art-direction",
};

/** "packaging" → "Packaging" (falls back to the code itself). */
export function fieldLabel(code) {
  return FIELDS.find((label) => FIELD_CODES[label] === code) ?? code;
}

// Each field gets a soft chip colour. Keeps tags readable + on-palette.
export const FIELD_STYLE = {
  Branding: { bg: "#E4EEEC", fg: "#15716B" },
  Packaging: { bg: "#F7E7DB", fg: "#C8653F" },
  "UI/UX": { bg: "#E7EEF4", fg: "#3E6E8E" },
  Illustration: { bg: "#F8E4DD", fg: "#C8653F" },
  Motion: { bg: "#ECE7F4", fg: "#6B5AA3" },
  Editorial: { bg: "#F7E2E6", fg: "#B0566B" },
  Social: { bg: "#E2EFE6", fg: "#3C8A5B" },
  "3D": { bg: "#EFEDE6", fg: "#6E817E" },
  Typography: { bg: "#E9E7E0", fg: "#38514E" },
  "Art Direction": { bg: "#F6EAD6", fg: "#B07B2E" },
};
