import { useOutletContext } from "react-router-dom";
import { LayoutGrid, Plus, Sparkles, Eye, Heart } from "lucide-react";

export default function MyPortfolio() {
  const { openUpload } = useOutletContext();

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Your work</p>
            <h1 className="page-title mt-1">My Portfolio</h1>
            <p className="page-sub">
              Publish your first project — this is what recruiters actually see.
            </p>
          </div>
          <button onClick={openUpload} className="btn-teal mt-2 shrink-0">
            <Plus size={16} /> Add project
          </button>
        </div>

        <div className="card mt-6 flex flex-col items-center justify-center px-6 py-16 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-teal-wash text-teal">
            <LayoutGrid size={24} />
          </span>
          <h3 className="mt-4 text-[22px] font-bold text-ink">Your portfolio is a blank canvas</h3>
          <p className="mt-2 max-w-md text-[15px] text-muted">
            Upload an image or video, tag the creative fields, and Folio will start matching you to
            briefs tonight.
          </p>
          <button onClick={openUpload} className="btn-teal mt-6">
            <Plus size={16} /> Add your first project
          </button>
        </div>
      </div>

      <aside className="space-y-5 lg:sticky lg:top-0 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
              <Sparkles size={15} className="text-teal" /> AI style breakdown
            </h3>
            <span className="rounded-full bg-cloud px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
              Auto
            </span>
          </div>
          <p className="mt-3 text-sm text-muted">
            How your tagged work breaks down across creative fields.
          </p>
          <p className="mt-3 text-sm text-muted">
            Tag your work and Folio will map the shape of your practice here.
          </p>
        </div>

        <div className="card p-5">
          <h3 className="text-[15px] font-semibold text-ink">Portfolio analytics</h3>
          <div className="mt-4 flex gap-8">
            <div>
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <Eye size={12} /> Views
              </p>
              <p className="mt-1 text-2xl font-bold text-ink">0</p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <Heart size={12} /> Appreciations
              </p>
              <p className="mt-1 text-2xl font-bold text-ink">0</p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
