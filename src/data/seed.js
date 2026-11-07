// ─────────────────────────────────────────────────────────────────────────
// Folio seed data — Thailand creative-industry marketplace
// Mirrors the Base44 build: 6 designers, 15 projects, 5 live briefs.
// ─────────────────────────────────────────────────────────────────────────

// The ten creative fields Folio matches portfolios on (order matches the UI).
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

// Duotone cover gradients so the grid reads like a design showcase
// without depending on any external image host.
const COVER = {
  mangoChili: "linear-gradient(135deg,#E7B07C 0%,#C8653F 100%)",
  siamBotanics: "linear-gradient(135deg,#E4EEEC 0%,#9FC3BD 100%)",
  chaYen: "linear-gradient(135deg,#F0D9B8 0%,#C99C66 100%)",
  silkRoute: "linear-gradient(135deg,#2C4A47 0%,#15716B 100%)",
  ariStudio: "linear-gradient(135deg,#D9C7A3 0%,#8FA68E 100%)",
  nagaNights: "linear-gradient(135deg,#C8653F 0%,#5B2A3A 100%)",
  fieldNotes: "linear-gradient(135deg,#E9E4D7 0%,#A7A08A 100%)",
  klongWallet: "linear-gradient(135deg,#15716B 0%,#0E524E 100%)",
  phuketFerries: "linear-gradient(135deg,#CFE3DF 0%,#7FA9A3 100%)",
  bangkokBiennale: "linear-gradient(135deg,#15716B 0%,#E7B07C 55%,#C8653F 100%)",
  ceramicFutures: "linear-gradient(135deg,#E8E2D5 0%,#C9B79A 100%)",
  neonSoi: "linear-gradient(135deg,#0E524E 0%,#C8653F 100%)",
  sabai: "linear-gradient(135deg,#E7B07C 0%,#C8653F 60%,#5B2A3A 100%)",
  monsoon: "linear-gradient(135deg,#9FC3BD 0%,#3E6E8E 100%)",
  lanna: "linear-gradient(135deg,#E9E7E0 0%,#38514E 100%)",
};

// ── Designers ────────────────────────────────────────────────────────────
export const designers = [
  {
    id: "nat",
    name: "ณัฐวดี ศรีสุข",
    nameEn: "Natwadee Srisuk",
    initials: "ณศ",
    title: "Graphic designer · Packaging",
    recruiterTitle: "Graphic designer",
    primaryField: "Packaging",
    location: "Bangkok",
    rate: 3200,
    languages: "Thai · English",
    openToWork: true,
    fields: ["Packaging", "Branding", "Typography"],
    aiSummary:
      "A packaging specialist whose practice is built around food and beverage brands — carton systems, label suites and shelf-ready typography that has to survive real supermarket lighting.",
    bio: "สิบปีในสาย packaging ทำงานกับแบรนด์อาหารและเครื่องดื่มไทย ตั้งแต่ซองขนมในร้านสะดวกซื้อไปจนถึงกล่องของขวัญที่ส่งออก",
    styleBreakdown: [
      { field: "Packaging", pct: 50 },
      { field: "Branding", pct: 17 },
      { field: "Typography", pct: 17 },
      { field: "Illustration", pct: 16 },
    ],
    projectIds: ["mango-chili", "siam-botanics", "cha-yen"],
  },
  {
    id: "pavina",
    name: "ปวีณา ตั้งมั่น",
    nameEn: "Pavina Tangman",
    initials: "ปต",
    title: "Brand designer",
    recruiterTitle: "Brand designer",
    primaryField: "Branding",
    location: "Bangkok",
    rate: 4500,
    languages: "Thai · English",
    openToWork: true,
    fields: ["Branding", "Art Direction", "Typography"],
    aiSummary:
      "A systems-minded brand designer — identities, art direction and type that scale from a logo to a whole visual language across print and screen.",
    bio: "นักออกแบบแบรนด์ที่คิดเป็นระบบ สนใจการวางภาษาภาพให้แบรนด์เติบโตได้ตั้งแต่โลโก้ไปจนถึงทุกจุดสัมผัส",
    styleBreakdown: [
      { field: "Branding", pct: 46 },
      { field: "Art Direction", pct: 23 },
      { field: "Typography", pct: 19 },
      { field: "Packaging", pct: 12 },
    ],
    projectIds: ["silk-route", "ari-studio"],
  },
  {
    id: "thanakrit",
    name: "ธนกฤต วงศ์ทอง",
    nameEn: "Thanakrit Wongthong",
    initials: "ธว",
    title: "Illustrator & type designer",
    recruiterTitle: "Illustrator & type designer",
    primaryField: "Illustration",
    location: "Chiang Mai",
    rate: 2800,
    languages: "Thai · English",
    openToWork: true,
    fields: ["Illustration", "Typography", "Editorial"],
    aiSummary:
      "An illustrator and type designer from Chiang Mai whose editorial work pairs hand-drawn mark-making with carefully set Thai and Latin type.",
    bio: "นักวาดภาพประกอบและออกแบบตัวอักษรจากเชียงใหม่ ชอบงานสิ่งพิมพ์ที่ผสมลายเส้นมือกับการจัดวางตัวอักษรไทย–ละติน",
    styleBreakdown: [
      { field: "Illustration", pct: 44 },
      { field: "Editorial", pct: 24 },
      { field: "Typography", pct: 20 },
      { field: "Social", pct: 12 },
    ],
    projectIds: ["naga-nights", "field-notes", "lanna-letters"],
  },
  {
    id: "meena",
    name: "มีนา ชาญวิทย์",
    nameEn: "Meena Chanwit",
    initials: "มช",
    title: "Product designer",
    recruiterTitle: "Product designer",
    primaryField: "UI/UX",
    location: "Bangkok",
    rate: 5000,
    languages: "Thai · English",
    openToWork: true,
    fields: ["UI/UX", "Motion", "3D"],
    aiSummary:
      "A product designer who sweats interface craft and motion detail in equal measure — fintech and travel flows built to feel effortless on a phone.",
    bio: "นักออกแบบผลิตภัณฑ์ที่ใส่ใจทั้งรายละเอียดของอินเทอร์เฟซและการเคลื่อนไหว ถนัดงานฟินเทคและการเดินทางบนมือถือ",
    styleBreakdown: [
      { field: "UI/UX", pct: 52 },
      { field: "Motion", pct: 24 },
      { field: "3D", pct: 16 },
      { field: "Branding", pct: 8 },
    ],
    projectIds: ["klong-wallet", "phuket-ferries"],
  },
  {
    id: "kawin",
    name: "กวินท์ อินทรีย์",
    nameEn: "Kawin Insi",
    initials: "กอ",
    title: "Motion & 3D artist",
    recruiterTitle: "Motion & 3D artist",
    primaryField: "Motion",
    location: "Remote (Thailand)",
    rate: 4000,
    languages: "Thai · English",
    openToWork: true,
    fields: ["Motion", "3D", "Social"],
    aiSummary:
      "A motion and 3D artist working remotely across Thailand — title sequences, looping idents and rendered stills with a bold, kinetic streak.",
    bio: "ศิลปินโมชันและ 3D ทำงานรีโมตทั่วไทย ถนัดไตเติลซีเควนซ์ ไอเดนต์ลูป และภาพเรนเดอร์ที่มีพลัง",
    styleBreakdown: [
      { field: "Motion", pct: 42 },
      { field: "3D", pct: 34 },
      { field: "Social", pct: 14 },
      { field: "Art Direction", pct: 10 },
    ],
    projectIds: ["bangkok-biennale", "ceramic-futures", "neon-soi"],
  },
  {
    id: "arunee",
    name: "อรุณี พงษ์ไพร",
    nameEn: "Arunee Pongprai",
    initials: "อพ",
    title: "Editorial & social designer",
    recruiterTitle: "Editorial & social designer",
    primaryField: "Editorial",
    location: "Khon Kaen",
    rate: 2200,
    languages: "Thai · English",
    openToWork: true,
    fields: ["Editorial", "Social", "Illustration"],
    aiSummary:
      "An editorial and social designer from Khon Kaen telling community stories — zines, campaigns and illustrated layouts rooted in Isan culture.",
    bio: "นักออกแบบงานสิ่งพิมพ์และโซเชียลจากขอนแก่น เล่าเรื่องชุมชนผ่านซีน แคมเปญ และเลย์เอาต์ภาพประกอบกลิ่นอายอีสาน",
    styleBreakdown: [
      { field: "Editorial", pct: 40 },
      { field: "Social", pct: 30 },
      { field: "Illustration", pct: 22 },
      { field: "Branding", pct: 8 },
    ],
    projectIds: ["sabai", "monsoon-market"],
  },
];

// ── Projects (the Discover feed) ─────────────────────────────────────────
export const projects = [
  {
    id: "mango-chili",
    title: "Mango Chili — packaging system",
    designerId: "nat",
    fields: ["Packaging", "Branding"],
    appreciations: 96,
    views: 1300,
    cover: COVER.mangoChili,
    role: "Art direction & design",
    fieldDepth: 74,
    description:
      "A warm, spice-forward identity for a Bangkok sauce maker — cartons, sachets and a shopfront system that had to work on a 7-Eleven shelf.",
  },
  {
    id: "siam-botanics",
    title: "Siam Botanics — label suite",
    designerId: "nat",
    fields: ["Packaging", "Typography"],
    appreciations: 51,
    views: 742,
    cover: COVER.siamBotanics,
    role: "Design & typography",
    fieldDepth: 68,
    description:
      "A botanical label suite for a Thai apothecary brand — a flexible type system that stretches across tinctures, teas and gift sets.",
  },
  {
    id: "cha-yen",
    title: "Cha Yen — cup & carton",
    designerId: "nat",
    fields: ["Packaging", "Illustration"],
    appreciations: 33,
    views: 410,
    cover: COVER.chaYen,
    role: "Illustration & packaging",
    fieldDepth: 61,
    description:
      "Cup, carton and takeaway system for a Thai milk-tea chain — illustrated with a nod to old Bangkok enamelware.",
  },
  {
    id: "silk-route",
    title: "Silk Route — brand identity",
    designerId: "pavina",
    fields: ["Branding", "Art Direction"],
    appreciations: 184,
    views: 2200,
    cover: COVER.silkRoute,
    role: "Brand & art direction",
    fieldDepth: 81,
    description:
      "A full identity for a boutique Thai silk house — mark, art direction and a campaign that modernises a heritage craft without losing it.",
  },
  {
    id: "ari-studio",
    title: "Ari Studio — visual system",
    designerId: "pavina",
    fields: ["Branding", "Typography"],
    appreciations: 121,
    views: 1600,
    cover: COVER.ariStudio,
    role: "Brand & type system",
    fieldDepth: 77,
    description:
      "A calm, modern visual system for an Ari-neighbourhood architecture studio — grid, type scale and a muted earthen palette.",
  },
  {
    id: "naga-nights",
    title: "Naga Nights — poster series",
    designerId: "thanakrit",
    fields: ["Illustration", "Editorial"],
    appreciations: 267,
    views: 3100,
    cover: COVER.nagaNights,
    role: "Illustration & layout",
    fieldDepth: 83,
    description:
      "A hand-drawn poster series for a Chiang Mai night festival — folklore nagas rendered in hot, humid neon.",
  },
  {
    id: "field-notes",
    title: "Field Notes — zine",
    designerId: "thanakrit",
    fields: ["Editorial", "Illustration"],
    appreciations: 74,
    views: 880,
    cover: COVER.fieldNotes,
    role: "Editorial design",
    fieldDepth: 70,
    description:
      "An independent nature zine, 'The Native' — long-form essays set against quiet, illustrated spreads about solitude in the north.",
  },
  {
    id: "klong-wallet",
    title: "Klong Wallet — mobile app",
    designerId: "meena",
    fields: ["UI/UX", "Motion"],
    appreciations: 203,
    views: 2900,
    cover: COVER.klongWallet,
    role: "Product design",
    fieldDepth: 85,
    description:
      "A friendly mobile wallet for everyday Thai payments — scan-to-pay, split bills and a delivery tracker, all with soft motion.",
  },
  {
    id: "phuket-ferries",
    title: "Phuket Ferries — booking flow",
    designerId: "meena",
    fields: ["UI/UX", "3D"],
    appreciations: 68,
    views: 1200,
    cover: COVER.phuketFerries,
    role: "UX & 3D",
    fieldDepth: 72,
    description:
      "A rebooked ferry-ticketing flow for the Andaman islands — calm wayfinding with soft 3D props to steady anxious travellers.",
  },
  {
    id: "bangkok-biennale",
    title: "Bangkok Biennale — title sequence",
    designerId: "kawin",
    fields: ["Motion", "3D"],
    appreciations: 158,
    views: 2000,
    cover: COVER.bangkokBiennale,
    role: "Motion & 3D",
    fieldDepth: 84,
    description:
      "A bold, kinetic title sequence for the Bangkok art biennale — type that smashes, folds and renders across creative visuals and brand identity.",
  },
  {
    id: "ceramic-futures",
    title: "Ceramic Futures — 3D stills",
    designerId: "kawin",
    fields: ["3D", "Art Direction"],
    appreciations: 81,
    views: 960,
    cover: COVER.ceramicFutures,
    role: "3D & art direction",
    fieldDepth: 73,
    description:
      "A set of rendered 3D stills for a contemporary ceramics label — balanced stones and glazed forms in soft studio light.",
  },
  {
    id: "neon-soi",
    title: "Neon Soi — looping idents",
    designerId: "kawin",
    fields: ["Motion", "Social"],
    appreciations: 44,
    views: 640,
    cover: COVER.neonSoi,
    role: "Motion design",
    fieldDepth: 66,
    description:
      "Looping social idents for a Bangkok street-food channel — glowing signage and market energy cut for vertical feeds.",
  },
  {
    id: "sabai",
    title: "Sabai — community zine",
    designerId: "arunee",
    fields: ["Illustration", "Social"],
    appreciations: 36,
    views: 470,
    cover: COVER.sabai,
    role: "Illustration & editorial",
    fieldDepth: 64,
    description:
      "A community zine documenting an Isan street-food night market — illustrated vendors, recipes and the people behind the carts.",
  },
  {
    id: "monsoon-market",
    title: "Monsoon Market — social campaign",
    designerId: "arunee",
    fields: ["Social", "Editorial"],
    appreciations: 58,
    views: 1300,
    cover: COVER.monsoon,
    role: "Social & editorial",
    fieldDepth: 69,
    description:
      "A rainy-season social campaign for a farmers' co-op in Khon Kaen — warm, photographic layouts that move produce fast.",
  },
  {
    id: "lanna-letters",
    title: "Lanna Letters — type specimen",
    designerId: "thanakrit",
    fields: ["Typography", "Editorial"],
    appreciations: 92,
    views: 1500,
    cover: COVER.lanna,
    role: "Type design",
    fieldDepth: 75,
    description:
      "A revival type specimen drawn from northern Lanna manuscript letterforms — a display face with a full editorial showing.",
  },
];

// ── Live briefs / roles ──────────────────────────────────────────────────
export const roles = [
  {
    id: "packaging-designer",
    title: "Packaging designer",
    company: "Siam Kitchen Co.",
    companyInitials: "SC",
    location: "Bangkok",
    employmentType: "Full-time",
    remote: false,
    salary: "฿45,000 – 65,000",
    salaryShort: "฿45,000 – 65,000",
    fields: ["Packaging", "Branding", "Typography"],
    brief: "Warm, shelf-ready packaging is the whole point of this brand.",
    screened: 1,
    shortlisted: 1,
    live: true,
  },
  {
    id: "brand-designer",
    title: "Brand designer",
    company: "Ari Studio",
    companyInitials: "AS",
    location: "Bangkok",
    employmentType: "Full-time",
    remote: false,
    salary: "฿55,000 – 80,000",
    salaryShort: "฿55,000 – 80,000",
    fields: ["Branding", "Art Direction", "Typography"],
    brief: "We want someone who thinks in systems, not one-off logos.",
    screened: 1,
    shortlisted: 0,
    live: true,
  },
  {
    id: "illustrator-contract",
    title: "Illustrator (contract)",
    company: "River Books",
    companyInitials: "RB",
    location: "Remote (Thailand)",
    employmentType: "Contract",
    remote: true,
    salary: "฿2,500 / day",
    salaryShort: "฿2,500 / day",
    fields: ["Illustration", "Editorial"],
    brief: "Hand-drawn work that survives being printed at 300dpi.",
    screened: 2,
    shortlisted: 0,
    live: true,
  },
  {
    id: "product-designer",
    title: "Product designer",
    company: "Klong Wallet",
    companyInitials: "KW",
    location: "Bangkok",
    employmentType: "Full-time",
    remote: true,
    salary: "฿70,000 – 110,000",
    salaryShort: "฿70,000 – 110,000",
    fields: ["UI/UX", "Motion", "3D"],
    brief: "Interface craft plus motion detail — not just screens.",
    screened: 1,
    shortlisted: 1,
    live: true,
  },
  {
    id: "motion-designer",
    title: "Motion designer",
    company: "Bangkok Biennale",
    companyInitials: "BB",
    location: "Remote (Thailand)",
    employmentType: "Freelance",
    remote: true,
    salary: "฿35,000 / project",
    salaryShort: "฿35,000 / project",
    fields: ["Motion", "3D", "Social"],
    brief: "Big screens, Bangkok light, and no fear of 3D.",
    screened: 1,
    shortlisted: 0,
    live: true,
  },
];

// Candidate match scores as surfaced in the recruiter dashboard when
// scoring against the default "Packaging designer" brief.
export const SEED_MATCH = {
  "packaging-designer": {
    nat: 79,
    pavina: 63,
    arunee: 23,
    thanakrit: 18,
    meena: 8,
    kawin: 8,
  },
};

// Pre-seeded shortlist (as shown in the recruiter Shortlists tab).
export const shortlist = [
  { designerId: "nat", roleId: "packaging-designer", score: 94, suggested: true },
  { designerId: "meena", roleId: "product-designer", score: 89, suggested: true },
];

// The "Matched for you" rail on the designer Discover page.
export const matchedForYou = [
  { roleId: "packaging-designer" },
  { roleId: "brand-designer" },
  { roleId: "illustrator-contract" },
];

// The signed-in user (designer + recruiter are the same person, as in the
// live preview — a fresh account with an empty portfolio).
export const currentUser = {
  name: "Mark Paramacharoenroj",
  email: "markparamacharoenroj@gmail.com",
  initials: "MP",
  location: "Bangkok",
  languages: "Thai · English",
  openToWork: true,
};

// Helpers
export const getDesigner = (id) => designers.find((d) => d.id === id);
export const getProject = (id) => projects.find((p) => p.id === id);
export const getRole = (id) => roles.find((r) => r.id === id);
