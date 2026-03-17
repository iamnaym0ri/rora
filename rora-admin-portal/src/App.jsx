import { Navigate, Route, Routes } from "react-router-dom";
import AccessGate from "./components/AccessGate.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import PortalShell from "./components/PortalShell.jsx";
import { usePortal } from "./portal/PortalContext.jsx";
import AccountsScreen from "./screens/AccountsScreen.jsx";
import AppealDetailScreen from "./screens/AppealDetailScreen.jsx";
import AppealsScreen from "./screens/AppealsScreen.jsx";
import AuditScreen from "./screens/AuditScreen.jsx";
import BugReportDetailScreen from "./screens/BugReportDetailScreen.jsx";
import BugReportsScreen from "./screens/BugReportsScreen.jsx";
import ContentDetailScreen from "./screens/ContentDetailScreen.jsx";
import DashboardScreen from "./screens/DashboardScreen.jsx";
import EmergencyScreen from "./screens/EmergencyScreen.jsx";
import FeedbackDetailScreen from "./screens/FeedbackDetailScreen.jsx";
import FeedbackScreen from "./screens/FeedbackScreen.jsx";
import GateScreen from "./screens/GateScreen.jsx";
import PerformanceScreen from "./screens/PerformanceScreen.jsx";
import PolicyScreen from "./screens/PolicyScreen.jsx";
import QueueScreen from "./screens/QueueScreen.jsx";
import ReportsScreen from "./screens/ReportsScreen.jsx";
import SettingsScreen from "./screens/SettingsScreen.jsx";
import TransparencyScreen from "./screens/TransparencyScreen.jsx";
import UserDetailScreen from "./screens/UserDetailScreen.jsx";
import UsersScreen from "./screens/UsersScreen.jsx";

function SessionGate({ children }) {
  const { bootState, isAuthenticated } = usePortal();

  if (bootState === "booting") {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default function App() {
  const { bootState, isAuthenticated } = usePortal();

  if (bootState === "booting") {
    return <LoadingScreen />;
  }

  return (
    <Routes>
      <Route path="/" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <GateScreen />} />
      <Route
        element={(
          <SessionGate>
            <PortalShell />
          </SessionGate>
        )}
      >
        <Route path="/dashboard" element={<AccessGate anyOf={["view_moderation_stats"]}><DashboardScreen /></AccessGate>} />
        <Route path="/queue" element={<AccessGate anyOf={["review_queue"]}><QueueScreen /></AccessGate>} />
        <Route path="/queue/item/:subjectType/:subjectId" element={<AccessGate anyOf={["review_queue"]}><ContentDetailScreen /></AccessGate>} />
        <Route path="/reports" element={<AccessGate anyOf={["handle_reports"]}><ReportsScreen /></AccessGate>} />
        <Route path="/appeals" element={<AccessGate anyOf={["review_appeals"]}><AppealsScreen /></AccessGate>} />
        <Route path="/appeals/:appealId" element={<AccessGate anyOf={["review_appeals"]}><AppealDetailScreen /></AccessGate>} />
        <Route path="/users" element={<AccessGate anyOf={["view_user_history"]}><UsersScreen /></AccessGate>} />
        <Route path="/users/:userId" element={<AccessGate anyOf={["view_user_history"]}><UserDetailScreen /></AccessGate>} />
        <Route path="/bug-reports" element={<AccessGate anyOf={["review_bug_reports"]}><BugReportsScreen /></AccessGate>} />
        <Route path="/bug-reports/:reportId" element={<AccessGate anyOf={["review_bug_reports"]}><BugReportDetailScreen /></AccessGate>} />
        <Route path="/feedback" element={<AccessGate anyOf={["review_feedback"]}><FeedbackScreen /></AccessGate>} />
        <Route path="/feedback/:feedbackId" element={<AccessGate anyOf={["review_feedback"]}><FeedbackDetailScreen /></AccessGate>} />
        <Route path="/performance" element={<AccessGate anyOf={["view_mod_performance"]}><PerformanceScreen /></AccessGate>} />
        <Route path="/transparency" element={<AccessGate anyOf={["generate_transparency_report"]}><TransparencyScreen /></AccessGate>} />
        <Route path="/audit" element={<AccessGate anyOf={["view_own_audit", "view_mod_audit", "view_full_audit"]}><AuditScreen /></AccessGate>} />
        <Route path="/accounts" element={<AccessGate anyOf={["manage_mods", "manage_admins"]}><AccountsScreen /></AccessGate>} />
        <Route path="/policy" element={<AccessGate anyOf={["adjust_policy_thresholds", "create_policy_version", "activate_policy"]}><PolicyScreen /></AccessGate>} />
        <Route path="/emergency" element={<AccessGate anyOf={["platform_kill_switch"]}><EmergencyScreen /></AccessGate>} />
        <Route path="/settings" element={<SettingsScreen />} />
      </Route>
      <Route path="*" element={<Navigate to={isAuthenticated ? "/dashboard" : "/"} replace />} />
    </Routes>
  );
}
