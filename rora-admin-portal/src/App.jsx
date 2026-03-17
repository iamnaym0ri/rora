import { Navigate, Route, Routes } from "react-router-dom";
import AccessGate from "./components/AccessGate.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import PortalShell from "./components/PortalShell.jsx";
import { usePortal } from "./portal/PortalContext.jsx";
import AccountsScreen from "./screens/AccountsScreen.jsx";
import AuditScreen from "./screens/AuditScreen.jsx";
import ContentDetailScreen from "./screens/ContentDetailScreen.jsx";
import DashboardScreen from "./screens/DashboardScreen.jsx";
import EmergencyScreen from "./screens/EmergencyScreen.jsx";
import GateScreen from "./screens/GateScreen.jsx";
import PolicyScreen from "./screens/PolicyScreen.jsx";
import QueueScreen from "./screens/QueueScreen.jsx";
import ReportsScreen from "./screens/ReportsScreen.jsx";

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
        <Route path="/audit" element={<AccessGate anyOf={["view_own_audit", "view_mod_audit", "view_full_audit"]}><AuditScreen /></AccessGate>} />
        <Route path="/accounts" element={<AccessGate anyOf={["manage_mods", "manage_admins"]}><AccountsScreen /></AccessGate>} />
        <Route path="/policy" element={<AccessGate anyOf={["adjust_policy_thresholds", "create_policy_version", "activate_policy"]}><PolicyScreen /></AccessGate>} />
        <Route path="/emergency" element={<AccessGate anyOf={["platform_kill_switch"]}><EmergencyScreen /></AccessGate>} />
      </Route>
      <Route path="*" element={<Navigate to={isAuthenticated ? "/dashboard" : "/"} replace />} />
    </Routes>
  );
}
