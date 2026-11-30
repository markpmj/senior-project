import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { Eye, Pencil, Users, Heart, Mail, Sparkles } from "lucide-react";
import Avatar from "../../components/Avatar.jsx";
import Cover from "../../components/Cover.jsx";
import FieldTag from "../../components/FieldTag.jsx";
import StyleBreakdown from "../../components/StyleBreakdown.jsx";
import { useRole } from "../../context/RoleContext.jsx";
import { useMe, useMyPortfolio } from "../../api/hooks.ts";

export default function MyProfile() {
  const { openUpload } = useOutletContext();
  const { showToast } = useRole();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const { data: portfolio } = useMyPortfolio();
  const [open, setOpen] = useState(me?.designer?.openToWork ?? true);

  if (!me) return null;
  const { profile, designer } = me;
  const published = portfolio?.projects.filter((p) => p.status === "published") ?? [];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <div className="card overflow-hidden">
          <div className="h-40 w-full bg-gradient-to-r from-teal-wash via-[#dcebe8] to-[#cfe3df]" />
          <div className="px-7 pb-7">
            <div className="-mt-12 flex flex-wrap items-end justify-between gap-4">
              <Avatar initials={profile.initials} seed="current" size={92} className="ring-4 ring-white" />
              <div className="mb-1 flex gap-3">
                <button onClick={() => showToast("Previewing as a recruiter")} className="btn-outline">
                  <Eye size={16} /> Preview as recruiter
                </button>
                <button onClick={() => showToast("Opening profile editor")} className="btn-teal">
                  <Pencil size={16} /> Edit profile
                </button>
              </div>
            </div>

            <div className="mt-2">
              <h1 className="thai text-[26px] font-extrabold tracking-tight text-ink">
                {profile.displayName}
              </h1>
              <p className="mt-1 text-[15px] text-body">{designer?.headline ?? "Graphic designer"}</p>
              {profile.location && (
                <p className="mt-1 flex items-center gap-1 text-muted">📍 {profile.location}</p>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-8 border-t border-line pt-5">
              <span className="rounded-full bg-teal px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-white">
                Open for work
              </span>
              <Stat icon={Users} label="Followers" value="0" />
              <Stat icon={Eye} label="Portfolio views" value={portfolio?.totals.views ?? 0} />
              <Stat icon={Heart} label="Appreciations" value={portfolio?.totals.appreciations ?? 0} />
            </div>

            <p className="mt-5 text-[15px] text-muted">
              No bio yet —{" "}
              <button onClick={() => showToast("Opening profile editor")} className="font-semibold text-teal">
                write one
              </button>{" "}
              so recruiters know what you make.
            </p>
          </div>
        </div>

        <div className="mt-8 flex items-center justify-between">
          <h2 className="text-[22px] font-bold text-ink">Selected projects</h2>
          <button onClick={() => navigate("/portfolio")} className="text-sm font-semibold text-teal">
            Manage portfolio
          </button>
        </div>
        {published.length === 0 ? (
          <div className="card mt-4 flex flex-col items-center justify-center px-6 py-14 text-center">
            <p className="max-w-md text-[15px] text-muted">
              Nothing published yet — your profile is only as strong as the work on it.
            </p>
            <button onClick={openUpload} className="btn-teal mt-5">
              Upload your first project
            </button>
          </div>
        ) : (
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            {published.slice(0, 6).map((p) => (
              <div key={p.id} className="card overflow-hidden">
                <Cover gradient={p.cover} image={p.coverImage} alt={p.title} className="h-40 w-full" />
                <div className="p-4">
                  <p className="truncate text-[15px] font-semibold text-ink">{p.title}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {p.fields.map((f) => (
                      <FieldTag key={f} field={f} size="sm" />
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <aside className="space-y-5 lg:sticky lg:top-0 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <div className="card p-5">
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <Sparkles size={15} className="text-teal" /> Style breakdown
          </h3>
          <div className="mt-3">
            {portfolio?.breakdown.length ? (
              <StyleBreakdown breakdown={portfolio.breakdown} />
            ) : (
              <p className="text-sm text-muted">
                Publish tagged work and KANSO will map the shape of your practice here.
              </p>
            )}
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-ink">Open for work</h3>
            <button
              onClick={() => setOpen((o) => !o)}
              className={`relative h-6 w-11 rounded-full transition ${open ? "bg-teal" : "bg-line"}`}
              aria-label="Toggle open for work"
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                  open ? "left-[22px]" : "left-0.5"
                }`}
              />
            </button>
          </div>
          <p className="mt-2 text-sm text-muted">
            Recruiters filter on this. Turn it off when you're booked.
          </p>
          <div className="mt-4 border-t border-line pt-4">
            <p className="eyebrow">Languages</p>
            <p className="mt-1 text-[15px] text-ink">
              {profile.languages.length ? profile.languages.join(" · ") : "Not set yet"}
            </p>
          </div>
          <p className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-sm text-muted">
            <Mail size={14} /> {profile.email}
          </p>
        </div>
      </aside>
    </div>
  );
}

function Stat({ icon: Icon, label, value }) {
  return (
    <div>
      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
        <Icon size={12} /> {label}
      </p>
      <p className="mt-1 text-xl font-bold text-ink">{value}</p>
    </div>
  );
}
