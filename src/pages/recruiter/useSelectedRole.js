import { useSearchParams } from "react-router-dom";

/**
 * The role a recruiter page is working on, kept in the URL (?roleId=…) so
 * links from My Roles and the dashboard land on the right role. Only live
 * roles can be picked unless `includeClosed` (applicants outlive a role);
 * an unknown id falls back to the first one.
 */
export function useSelectedRole(myRoles, { includeClosed = false } = {}) {
  const [params, setParams] = useSearchParams();
  const roles = (myRoles ?? []).filter((r) => includeClosed || r.live);
  const wanted = params.get("roleId");
  const roleId = roles.some((r) => r.id === wanted) ? wanted : roles[0]?.id;

  const selectRole = (id) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.set("roleId", id);
        return next;
      },
      { replace: true },
    );

  return { roles, roleId, role: roles.find((r) => r.id === roleId), selectRole };
}
