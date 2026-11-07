import { useState, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar.jsx";
import Topbar from "./Topbar.jsx";
import Toast from "./Toast.jsx";
import AddProjectModal from "./AddProjectModal.jsx";
import PostRoleModal from "./PostRoleModal.jsx";
import { useRole } from "../context/RoleContext.jsx";

const RECRUITER_PATHS = ["/dashboard", "/talent", "/shortlists", "/roles"];

export default function Layout() {
  const { role, setRole } = useRole();
  const { pathname } = useLocation();
  const [addOpen, setAddOpen] = useState(false);
  const [postOpen, setPostOpen] = useState(false);

  // Keep the role (and therefore the sidebar) in sync with the current route,
  // so a direct link or a page refresh lands in the right experience.
  useEffect(() => {
    const expected = RECRUITER_PATHS.includes(pathname) ? "recruiter" : "designer";
    if (expected !== role) setRole(expected);
  }, [pathname, role, setRole]);

  const openUpload = () => setAddOpen(true);
  const openPostRole = () => setPostOpen(true);
  const onPrimary = () => (role === "designer" ? openUpload() : openPostRole());

  return (
    <div className="flex h-screen overflow-hidden bg-cloud">
      <Sidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Topbar onPrimary={onPrimary} />
        <main className="flex-1 overflow-y-auto px-8 py-8">
          <div className="mx-auto max-w-app">
            <Outlet context={{ openUpload, openPostRole }} />
          </div>
        </main>
      </div>

      <AddProjectModal open={addOpen} onClose={() => setAddOpen(false)} />
      <PostRoleModal open={postOpen} onClose={() => setPostOpen(false)} />
      <Toast />
    </div>
  );
}
