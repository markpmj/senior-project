import { NavLink, useNavigate } from "react-router-dom";
import {
  Compass,
  LayoutGrid,
  Briefcase,
  Send,
  User,
  LayoutDashboard,
  Search,
  Bookmark,
  FolderKanban,
  Inbox,
  ArrowLeftRight,
  LogOut,
} from "lucide-react";
import Avatar from "./Avatar.jsx";
import { useRole } from "../context/RoleContext.jsx";
import { useMe, useUpdateMe } from "../api/hooks.ts";
import { useAuth } from "../auth/auth-context.ts";
import { canUse, homeOf, onboardingFor } from "../auth/routing.ts";

const DESIGNER_NAV = [
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/portfolio", label: "My Portfolio", icon: LayoutGrid },
  { to: "/jobs", label: "Find Jobs", icon: Briefcase },
  { to: "/applications", label: "Applications", icon: Send },
  { to: "/profile", label: "My Profile", icon: User },
];

const RECRUITER_NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/talent", label: "Search Talent", icon: Search },
  { to: "/applicants", label: "Applicants", icon: Inbox },
  { to: "/shortlists", label: "Shortlists", icon: Bookmark },
  { to: "/roles", label: "My Roles", icon: FolderKanban },
];

export default function Sidebar() {
  const { role, setRole } = useRole();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const updateMe = useUpdateMe();
  const { signOut } = useAuth();
  const nav = role === "designer" ? DESIGNER_NAV : RECRUITER_NAV;
  const otherView = role === "designer" ? "recruiter" : "designer";
  const canSwitch = me ? canUse(me, otherView) : false;

  const switchRole = () => {
    if (!me) return;
    if (!canSwitch) {
      // e.g. a designer without a company: create one first.
      navigate(onboardingFor(otherView));
      return;
    }
    setRole(otherView);
    navigate(homeOf(otherView));
    // Remember the choice for next log-in; the switch itself doesn't wait for it.
    updateMe.mutate({ activeView: otherView });
  };

  const logOut = async () => {
    await signOut();
    setRole("designer");
    navigate("/");
  };

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col overflow-y-auto border-r border-line bg-cloud px-4 py-5">
      <div className="flex items-center gap-2 px-2">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-teal text-sm font-bold text-white">
          K
        </span>
        <span className="text-[20px] font-extrabold tracking-tight text-ink">KANSO</span>
      </div>

      <div className="mt-5 rounded-card bg-teal-wash/70 px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal/70">
          Signed in as
        </p>
        <p className="text-[15px] font-semibold text-teal">
          {role === "designer" ? "Graphic designer" : "Recruiter"}
        </p>
      </div>

      <nav className="mt-5 flex flex-col gap-1">
        {nav.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] font-medium transition ${
                isActive
                  ? "bg-teal text-white shadow-card"
                  : "text-body hover:bg-white/70 hover:text-ink"
              }`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto border-t border-line pt-4">
        <div className="flex items-center gap-3 px-2">
          <Avatar initials={me?.profile.initials ?? ""} seed="current" size={38} />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-ink">{me?.profile.displayName}</p>
            <p className="truncate text-xs text-muted">{me?.profile.email}</p>
          </div>
        </div>
        <button
          onClick={switchRole}
          className="mt-3 flex w-full items-center gap-3 rounded-full px-4 py-2 text-left text-sm font-medium text-teal transition hover:bg-white/70"
        >
          <ArrowLeftRight size={16} className="shrink-0" />
          {canSwitch
            ? `Switch to ${otherView} view`
            : otherView === "recruiter"
              ? "Start hiring — add a company"
              : "Become a designer — add a profile"}
        </button>
        <button
          onClick={logOut}
          className="flex w-full items-center gap-3 rounded-full px-4 py-2 text-sm font-medium text-muted transition hover:bg-white/70 hover:text-ink"
        >
          <LogOut size={16} />
          Log out
        </button>
      </div>
    </aside>
  );
}
