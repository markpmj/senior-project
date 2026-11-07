import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Landing from "./pages/Landing.jsx";
import Discover from "./pages/designer/Discover.jsx";
import MyPortfolio from "./pages/designer/MyPortfolio.jsx";
import FindJobs from "./pages/designer/FindJobs.jsx";
import Applications from "./pages/designer/Applications.jsx";
import MyProfile from "./pages/designer/MyProfile.jsx";
import Dashboard from "./pages/recruiter/Dashboard.jsx";
import SearchTalent from "./pages/recruiter/SearchTalent.jsx";
import Shortlists from "./pages/recruiter/Shortlists.jsx";
import MyRoles from "./pages/recruiter/MyRoles.jsx";

export default function App() {
  return (
    <Routes>
      {/* Public landing page (also where Log out returns you) */}
      <Route path="/" element={<Landing />} />

      <Route element={<Layout />}>
        {/* Designer */}
        <Route path="/discover" element={<Discover />} />
        <Route path="/portfolio" element={<MyPortfolio />} />
        <Route path="/jobs" element={<FindJobs />} />
        <Route path="/applications" element={<Applications />} />
        <Route path="/profile" element={<MyProfile />} />
        {/* Recruiter */}
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/talent" element={<SearchTalent />} />
        <Route path="/shortlists" element={<Shortlists />} />
        <Route path="/roles" element={<MyRoles />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
