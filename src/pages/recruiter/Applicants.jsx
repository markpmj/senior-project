import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ChevronDown, History, Plus, Check, Inbox } from "lucide-react";
import Avatar from "../../components/Avatar.jsx";
import MatchBadge from "../../components/MatchBadge.jsx";
import StatusPill from "../../components/StatusPill.jsx";
import ApplicationTimeline from "../../components/ApplicationTimeline.jsx";
import CandidateModal from "../../components/CandidateModal.jsx";
import { LoadingBlock, ErrorBlock } from "../../components/QueryStatus.jsx";
import { useRole } from "../../context/RoleContext.jsx";
import {
  useAddShortlist,
  useApplicants,
  useMyRoles,
  useRemoveShortlist,
  useSetApplicationStatus,
} from "../../api/hooks.ts";
import { features } from "../../api/index.ts";
import { RECRUITER_STATUSES, STATUS_LABEL, formatDate } from "../../lib/applications.js";
import { useSelectedRole } from "./useSelectedRole.js";

export default function Applicants() {
  const { openPostRole } = useOutletContext();
  const myRoles = useMyRoles();
  const { roles, roleId, role, selectRole } = useSelectedRole(myRoles.data, {
    includeClosed: true,
  });
  const applicants = useApplicants(features.pipeline ? roleId : undefined);
  const [activeId, setActiveId] = useState(null);
  const list = applicants.data ?? [];
  const active = list.find((a) => a.id === activeId) ?? null;

  const header = (
    <>
      <p className="eyebrow">Hiring pipeline</p>
      <h1 className="page-title mt-1">Applicants</h1>
      <p className="page-sub">
        Everyone who applied, ranked by how well their work fits the brief. Move them along and they
        see the status on their side.
      </p>
    </>
  );

  if (!features.pipeline) {
    return (
      <div>
        {header}
        <div className="card mt-6 px-6 py-14 text-center">
          <p className="text-[17px] font-semibold text-ink">Applications open soon</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Designers will be able to apply to your roles in the next update.
          </p>
        </div>
      </div>
    );
  }

  if (myRoles.isSuccess && roles.length === 0) {
    return (
      <div>
        {header}
        <div className="card mt-6 px-6 py-12 text-center">
          <p className="text-[17px] font-semibold text-ink">No roles yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Post a role and designers can apply to it from Find Jobs.
          </p>
          <button onClick={openPostRole} className="btn-teal mx-auto mt-5">
            <Plus size={16} /> Post a role
          </button>
        </div>
      </div>
    );
  }

  const activeCount = list.filter((a) => a.status !== "withdrawn").length;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>{header}</div>
        <div className="mt-2 text-right">
          <p className="eyebrow">Role</p>
          <div className="relative mt-2">
            <select
              value={roleId ?? ""}
              onChange={(e) => selectRole(e.target.value)}
              aria-label="Role"
              className="appearance-none rounded-xl border border-line bg-white py-2.5 pl-4 pr-10 text-[15px] font-medium text-ink outline-none focus:border-teal"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} · {r.company}
                  {r.live ? "" : " (closed)"}
                </option>
              ))}
            </select>
            <ChevronDown
              size={16}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
            />
          </div>
        </div>
      </div>

      <div className="mt-6">
        {applicants.isError ? (
          <ErrorBlock error={applicants.error} onRetry={applicants.refetch} />
        ) : !applicants.data ? (
          <LoadingBlock />
        ) : list.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-14 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-teal-wash text-teal">
              <Inbox size={22} />
            </span>
            <p className="mt-4 text-[17px] font-semibold text-ink">No applications yet</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted">
              {role?.live
                ? "Designers see this role in Find Jobs, ranked by how well their work fits. Applications land here."
                : "This role is closed, so it no longer takes applications."}
            </p>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted">
              {activeCount} active application{activeCount === 1 ? "" : "s"} for {role?.title}
              {list.length > activeCount ? ` · ${list.length - activeCount} withdrawn` : ""}
            </p>
            <div className="mt-4 space-y-4">
              {list.map((a) => (
                <ApplicantRow key={a.id} applicant={a} onOpen={() => setActiveId(a.id)} />
              ))}
            </div>
          </>
        )}
      </div>

      <CandidateModal candidate={active} roleId={roleId} onClose={() => setActiveId(null)} />
    </div>
  );
}

function ApplicantRow({ applicant: a, onOpen }) {
  const { showToast } = useRole();
  const [showHistory, setShowHistory] = useState(false);
  const setStatus = useSetApplicationStatus();
  const addShortlist = useAddShortlist();
  const removeShortlist = useRemoveShortlist();
  const { designer: d } = a;
  const withdrawn = a.status === "withdrawn";

  const move = (status) =>
    setStatus.mutate(
      { applicationId: a.id, status },
      {
        onSuccess: () => showToast(`${d.name}: ${STATUS_LABEL[status]}`),
        onError: (e) => showToast(e.message),
      },
    );

  const toggleShortlist = () => {
    const params = { roleId: a.roleId, designerId: d.id };
    const mutation = a.shortlisted ? removeShortlist : addShortlist;
    mutation.mutate(params, {
      onSuccess: () =>
        showToast(a.shortlisted ? `${d.name} removed from shortlist` : `${d.name} shortlisted`),
      onError: (e) => showToast(e.message),
    });
  };

  return (
    <div className={`card p-5 ${withdrawn ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-start gap-4">
        <Avatar initials={d.initials} seed={d.id} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onOpen}
              className="thai text-[17px] font-semibold text-ink hover:text-teal"
            >
              {d.name}
            </button>
            <StatusPill status={a.status} />
          </div>
          <p className="text-sm text-muted">
            {[d.recruiterTitle, d.location].filter(Boolean).join(" · ")} · applied{" "}
            {formatDate(a.appliedAt)}
          </p>
          <p className="mt-2 text-sm text-body">{a.explanation}</p>
          {a.coverNote && <p className="mt-2 text-sm italic text-body">“{a.coverNote}”</p>}
        </div>
        <MatchBadge score={a.score} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        {withdrawn ? (
          <p className="text-sm text-muted">The designer withdrew this application.</p>
        ) : (
          <label className="flex items-center gap-2 text-sm text-muted">
            Status
            <select
              value={a.status === "applied" ? "" : a.status}
              onChange={(e) => e.target.value && move(e.target.value)}
              disabled={setStatus.isPending}
              className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm text-ink outline-none focus:border-teal"
              aria-label={`Status for ${d.name}`}
            >
              {a.status === "applied" && <option value="">New — choose…</option>}
              {RECRUITER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        )}
        <button onClick={onOpen} className="btn-outline py-2">
          View work
        </button>
        <button
          onClick={toggleShortlist}
          disabled={addShortlist.isPending || removeShortlist.isPending}
          className="btn-outline py-2 disabled:opacity-60"
          aria-pressed={a.shortlisted}
        >
          {a.shortlisted ? <Check size={15} /> : <Plus size={15} />}
          {a.shortlisted ? "Shortlisted" : "Shortlist"}
        </button>
        <button
          onClick={() => setShowHistory((v) => !v)}
          className="ml-auto flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"
          aria-expanded={showHistory}
        >
          <History size={15} /> History
        </button>
      </div>
      {showHistory && (
        <div className="mt-4">
          <ApplicationTimeline events={a.events} />
        </div>
      )}
    </div>
  );
}
