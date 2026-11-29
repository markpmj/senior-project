import { Search, Bell, Plus } from "lucide-react";
import Avatar from "./Avatar.jsx";
import { useRole } from "../context/RoleContext.jsx";
import { useMe } from "../api/hooks.ts";

export default function Topbar({ onPrimary }) {
  const { role } = useRole();
  const { data: me } = useMe();
  const isDesigner = role === "designer";

  return (
    <header className="z-30 flex shrink-0 items-center gap-4 border-b border-line bg-cloud/90 px-8 py-4 backdrop-blur">
      <div className="relative max-w-xl flex-1">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input
          className="w-full rounded-full border border-line bg-white py-2.5 pl-11 pr-4 text-[15px] text-ink placeholder:text-muted/80 outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/15"
          placeholder={
            isDesigner
              ? "Search projects, fields, designers"
              : 'Search by the work — "packaging, F&B"'
          }
        />
      </div>
      <button className="relative grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-white">
        <Bell size={19} />
        <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-clay" />
      </button>
      <Avatar initials={me?.profile.initials ?? ""} seed="current" size={38} />
      <button onClick={onPrimary} className="btn-teal">
        <Plus size={16} />
        {isDesigner ? "Upload work" : "Post a role"}
      </button>
    </header>
  );
}
