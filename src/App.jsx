import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Landing from "./pages/Landing.jsx";
import AuthPage from "./pages/auth/AuthPage.tsx";
import AppHome from "./pages/auth/AppHome.tsx";
import Onboarding from "./pages/auth/Onboarding.tsx";
import RequireAccount from "./auth/RequireAccount.tsx";
import RequireSignedIn from "./auth/RequireSignedIn.tsx";
import Discover from "./pages/designer/Discover.jsx";
import MyPortfolio from "./pages/designer/MyPortfolio.jsx";
import FindJobs from "./pages/designer/FindJobs.jsx";
import Applications from "./pages/designer/Applications.jsx";
import MyProfile from "./pages/designer/MyProfile.jsx";
import Dashboard from "./pages/recruiter/Dashboard.jsx";
import SearchTalent from "./pages/recruiter/SearchTalent.jsx";
import Shortlists from "./pages/recruiter/Shortlists.jsx";
import Applicants from "./pages/recruiter/Applicants.jsx";
import MyRoles from "./pages/recruiter/MyRoles.jsx";

export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />

      {/* Signed in, any account state */}
      <Route
        path="/app"
        element={
          <RequireSignedIn>
            <AppHome />
          </RequireSignedIn>
        }
      />
      <Route
        path="/onboarding"
        element={
          <RequireSignedIn>
            <Onboarding />
          </RequireSignedIn>
        }
      />

      {/* Signed in with the right profile for the page */}
      <Route
        element={
          <RequireAccount>
            <Layout />
          </RequireAccount>
        }
      >
        {/* Designer */}
        <Route path="/discover" element={<Discover />} />
        <Route path="/portfolio" element={<MyPortfolio />} />
        <Route path="/jobs" element={<FindJobs />} />
        <Route path="/applications" element={<Applications />} />
        <Route path="/profile" element={<MyProfile />} />
        {/* Recruiter */}
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/talent" element={<SearchTalent />} />
        <Route path="/applicants" element={<Applicants />} />
        <Route path="/shortlists" element={<Shortlists />} />
        <Route path="/roles" element={<MyRoles />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
