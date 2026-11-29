import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Upload,
  Sparkles,
  Target,
  Search,
  Check,
  Palette,
  Briefcase,
  MapPin,
  Heart,
} from "lucide-react";
import Cover from "../components/Cover.jsx";
import FieldTag from "../components/FieldTag.jsx";
import Avatar from "../components/Avatar.jsx";
import { useFeed } from "../api/hooks.ts";

export default function Landing() {
  const navigate = useNavigate();
  const { data: projects = [] } = useFeed();

  // Sign-up remembers which side the visitor picked; already signed-in users
  // are sent straight to the matching home page.
  const enter = (role) => navigate(`/signup?as=${role}`);

  const featured = projects.slice(0, 6);
  const hero = projects[0];
  const heroSide = projects[5];

  return (
    <div className="min-h-screen bg-cloud text-ink">
      {/* ── Nav ─────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-cloud/80 backdrop-blur">
        <div className="mx-auto flex max-w-app items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-teal text-sm font-bold text-white">
              F
            </span>
            <span className="text-[20px] font-extrabold tracking-tight">Folio</span>
          </div>
          <nav className="hidden items-center gap-8 text-sm font-medium text-body md:flex">
            <a href="#how" className="transition hover:text-teal">How it works</a>
            <a href="#designers" className="transition hover:text-teal">For designers</a>
            <a href="#recruiters" className="transition hover:text-teal">For recruiters</a>
            <a href="#work" className="transition hover:text-teal">The work</a>
          </nav>
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/login")}
              className="text-sm font-semibold text-ink transition hover:text-teal"
            >
              Log in
            </button>
            <button onClick={() => enter("designer")} className="btn-teal">
              Get started
            </button>
          </div>
        </div>
      </header>

      {/* ── Hero ────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[480px] w-[480px] rounded-full bg-teal-wash blur-3xl" />
        <div className="pointer-events-none absolute -left-32 top-40 h-80 w-80 rounded-full bg-sand/20 blur-3xl" />
        <div className="mx-auto grid max-w-app items-center gap-12 px-6 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-teal">
              <Sparkles size={13} /> Portfolio-first hiring · Thailand
            </span>
            <h1 className="mt-6 text-[clamp(40px,6vw,68px)] font-extrabold leading-[1.02] tracking-tight">
              Hired for the{" "}
              <span className="relative whitespace-nowrap text-teal">
                work
                <svg
                  className="absolute -bottom-2 left-0 w-full"
                  height="10"
                  viewBox="0 0 200 10"
                  preserveAspectRatio="none"
                >
                  <path d="M2 7 Q 100 0 198 6" fill="none" stroke="#E7B07C" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
              , not the résumé.
            </h1>
            <p className="mt-6 max-w-lg text-[18px] leading-relaxed text-body">
              Folio is where Thailand's graphic designers get discovered. Publish your
              portfolio, let Folio tag and match it, and get in front of the briefs that
              actually fit your craft.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button onClick={() => enter("designer")} className="btn-teal text-[15px]">
                <Palette size={17} /> Join as a designer
              </button>
              <button onClick={() => enter("recruiter")} className="btn-outline text-[15px]">
                <Briefcase size={17} /> Hire designers
              </button>
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-muted">
              <MapPin size={14} /> Bangkok · Chiang Mai · Khon Kaen · Phuket & remote across Thailand
            </p>
          </div>

          {/* Hero visual — floating portfolio cards + a match ring */}
          <div className="relative mx-auto w-full max-w-md">
            {hero && (
              <div className="card overflow-hidden">
                <Cover gradient={hero.cover} image={hero.coverImage} alt={hero.title} label={hero.fields[0]} className="h-48 w-full" />
                <div className="p-5">
                  <h3 className="text-[17px] font-semibold">{hero.title}</h3>
                  <div className="mt-2 flex items-center gap-2 text-sm text-muted">
                    <Avatar initials={hero.designer.initials} seed={hero.designer.id} size={20} />
                    <span className="thai">{hero.designer.name}</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    {hero.fields.map((f) => (
                      <FieldTag key={f} field={f} size="sm" />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {heroSide && (
              <div className="absolute -left-10 -top-8 hidden w-40 rotate-[-7deg] card overflow-hidden shadow-pop sm:block">
                <Cover gradient={heroSide.cover} image={heroSide.coverImage} alt={heroSide.title} label={heroSide.fields[0]} className="h-20 w-full" />
                <div className="p-3">
                  <p className="truncate text-xs font-semibold">{heroSide.title}</p>
                </div>
              </div>
            )}

            <div className="absolute -right-6 -bottom-6 flex items-center gap-3 rounded-2xl bg-white p-4 shadow-pop">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-teal-wash text-teal">
                <Check size={20} />
              </span>
              <div className="leading-tight">
                <p className="text-sm font-semibold">Strong match</p>
                <p className="text-xs text-muted">matched by the work</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── How it works ────────────────────────────────────── */}
      <section id="how" className="mx-auto max-w-app px-6 py-20">
        <div className="text-center">
          <p className="eyebrow">How Folio works</p>
          <h2 className="mt-2 text-[clamp(28px,4vw,40px)] font-extrabold tracking-tight">
            Matched by the work itself
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-[17px] text-body">
            No keyword-stuffed CVs. Folio reads the shape of your practice and lines it up
            against real briefs.
          </p>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <Step
            icon={Upload}
            n="01"
            title="Publish your work"
            body="Upload projects, tag the creative fields, and write the brief behind each one."
          />
          <Step
            icon={Sparkles}
            n="02"
            title="Folio categorises it"
            body="Every project is tagged and aggregated into a style breakdown across ten creative fields."
          />
          <Step
            icon={Target}
            n="03"
            title="Get matched to briefs"
            body="Each brief is scored against your portfolio with a colour-coded match ring and a one-line why."
          />
        </div>
      </section>

      {/* ── Two sides ───────────────────────────────────────── */}
      <section className="mx-auto max-w-app px-6 pb-8">
        <div className="grid gap-6 lg:grid-cols-2">
          <div id="designers" className="card p-8">
            <span className="inline-flex items-center gap-2 rounded-full bg-teal-wash px-3 py-1 text-xs font-semibold text-teal">
              <Palette size={13} /> For designers
            </span>
            <h3 className="mt-4 text-[26px] font-bold tracking-tight">
              Be seen for your craft
            </h3>
            <ul className="mt-5 space-y-3">
              {[
                "A portfolio that recruiters actually browse",
                "AI style breakdown that maps your practice",
                "Briefs matched to your work, not your title",
                "One-click apply with a live status tracker",
              ].map((t) => (
                <Bullet key={t}>{t}</Bullet>
              ))}
            </ul>
            <button onClick={() => enter("designer")} className="btn-teal mt-7">
              Build your portfolio <ArrowRight size={16} />
            </button>
          </div>

          <div id="recruiters" className="card p-8">
            <span className="inline-flex items-center gap-2 rounded-full bg-sand/25 px-3 py-1 text-xs font-semibold text-clay">
              <Briefcase size={13} /> For recruiters
            </span>
            <h3 className="mt-4 text-[26px] font-bold tracking-tight">
              Hire on the portfolio
            </h3>
            <ul className="mt-5 space-y-3">
              {[
                "Search talent by the work — “packaging, F&B, warm illustration”",
                "Portfolios auto-screened before you open a single one",
                "A hiring funnel that reads at a glance",
                "Shortlists and AI portfolio summaries per candidate",
              ].map((t) => (
                <Bullet key={t}>{t}</Bullet>
              ))}
            </ul>
            <button onClick={() => enter("recruiter")} className="btn-outline mt-7">
              Post a role <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {/* ── Match-signal feature ────────────────────────────── */}
      <section className="mx-auto max-w-app px-6 py-20">
        <div className="card grid items-center gap-10 overflow-hidden p-8 lg:grid-cols-2 lg:p-12">
          <div>
            <p className="eyebrow">The match signal</p>
            <h2 className="mt-2 text-[clamp(26px,3.5vw,36px)] font-extrabold tracking-tight">
              Colour-coded, honest, explainable
            </h2>
            <p className="mt-4 text-[17px] leading-relaxed text-body">
              Every designer-to-brief pairing is rated by how their work overlaps the brief —
              weighted by how much of their practice each field represents — and shown as a
              plain-language match, never a mystery number.
            </p>
          </div>
          <div className="space-y-3">
            <Tier
              color="#15716B"
              label="Strong match"
              desc="The work lines up across the whole brief."
            />
            <Tier
              color="#E7B07C"
              label="Good match"
              desc="Covers most of what the brief needs."
            />
            <Tier
              color="#B7BEBC"
              label="A stretch"
              desc="Little overlap with this brief yet."
            />
          </div>
        </div>
      </section>

      {/* ── Featured work ───────────────────────────────────── */}
      <section id="work" className="mx-auto max-w-app px-6 pb-20">
        <div className="flex items-end justify-between">
          <div>
            <p className="eyebrow">Fresh from the community</p>
            <h2 className="mt-2 text-[clamp(26px,3.5vw,36px)] font-extrabold tracking-tight">
              The work on Folio
            </h2>
          </div>
          <button onClick={() => enter("designer")} className="hidden text-sm font-semibold text-teal sm:block">
            Explore Discover →
          </button>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((p) => {
            const d = p.designer;
            return (
              <button
                key={p.id}
                onClick={() => enter("designer")}
                className="group card overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-pop"
              >
                <Cover gradient={p.cover} image={p.coverImage} alt={p.title} label={p.fields[0]} className="h-44 w-full" />
                <div className="flex items-center justify-between p-4">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold">{p.title}</p>
                    <p className="thai truncate text-sm text-muted">{d.name}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 text-sm text-muted">
                    <Heart size={13} /> {p.appreciations}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── CTA band ────────────────────────────────────────── */}
      <section className="px-6 pb-20">
        <div className="mx-auto max-w-app overflow-hidden rounded-[24px] bg-teal px-8 py-16 text-center text-white">
          <h2 className="mx-auto max-w-2xl text-[clamp(28px,4vw,42px)] font-extrabold leading-tight tracking-tight">
            Ready to be seen for your work?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-[17px] text-white/80">
            Join Thailand's portfolio-first hiring community — it takes one project to start.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => enter("designer")}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[15px] font-semibold text-teal transition hover:bg-white/90"
            >
              <Palette size={17} /> Join as a designer
            </button>
            <button
              onClick={() => enter("recruiter")}
              className="inline-flex items-center gap-2 rounded-full border border-white/40 px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-white/10"
            >
              <Search size={17} /> Hire designers
            </button>
          </div>
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────── */}
      <footer className="border-t border-line">
        <div className="mx-auto max-w-app px-6 py-12">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-teal text-sm font-bold text-white">
                F
              </span>
              <span className="text-[18px] font-extrabold tracking-tight">Folio</span>
            </div>
            <nav className="flex flex-wrap gap-6 text-sm text-muted">
              <a href="#how" className="hover:text-teal">How it works</a>
              <a href="#designers" className="hover:text-teal">For designers</a>
              <a href="#recruiters" className="hover:text-teal">For recruiters</a>
              <a href="#work" className="hover:text-teal">The work</a>
            </nav>
          </div>
          <p className="mt-8 text-xs text-muted">
            © {new Date().getFullYear()} Folio · A portfolio-first creative hiring platform for Thailand.
            Student project — not affiliated with any real company.
          </p>
        </div>
      </footer>
    </div>
  );
}

function Step({ icon: Icon, n, title, body }) {
  return (
    <div className="card p-7">
      <div className="flex items-center justify-between">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-teal-wash text-teal">
          <Icon size={20} />
        </span>
        <span className="text-sm font-bold text-line">{n}</span>
      </div>
      <h3 className="mt-5 text-[19px] font-bold">{title}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-body">{body}</p>
    </div>
  );
}

function Bullet({ children }) {
  return (
    <li className="flex items-start gap-3 text-[15px] text-body">
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-teal-wash text-teal">
        <Check size={13} />
      </span>
      {children}
    </li>
  );
}

function Tier({ color, label, desc }) {
  return (
    <div className="flex items-start gap-3 rounded-card border border-line bg-cloud/50 p-4">
      <span
        className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />
      <div>
        <p className="text-[15px] font-semibold text-ink">{label}</p>
        <p className="text-sm text-muted">{desc}</p>
      </div>
    </div>
  );
}
