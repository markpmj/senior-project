import { useRole } from "../context/RoleContext.jsx";
import { useAddShortlist, useRemoveShortlist } from "../api/hooks.ts";

/** Add a designer to a role's shortlist, or take them off it again. */
export function useShortlistToggle(roleId, designer, shortlisted) {
  const { showToast } = useRole();
  const add = useAddShortlist();
  const remove = useRemoveShortlist();

  const toggle = () => {
    const mutation = shortlisted ? remove : add;
    mutation.mutate(
      { roleId, designerId: designer.id },
      {
        onSuccess: () =>
          showToast(
            shortlisted
              ? `${designer.name} removed from shortlist`
              : `${designer.name} shortlisted`,
          ),
        onError: (e) => showToast(e.message),
      },
    );
  };

  return { toggle, pending: add.isPending || remove.isPending };
}
