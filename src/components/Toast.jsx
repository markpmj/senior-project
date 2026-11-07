import { Check } from "lucide-react";
import { useRole } from "../context/RoleContext.jsx";

export default function Toast() {
  const { toast } = useRole();
  if (!toast) return null;
  return (
    <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 animate-pop">
      <div className="flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-medium text-white shadow-pop">
        <span className="grid h-5 w-5 place-items-center rounded-full bg-teal">
          <Check size={13} />
        </span>
        {toast}
      </div>
    </div>
  );
}
