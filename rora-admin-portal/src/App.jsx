import { Navigate, Route, Routes } from "react-router-dom";
import AccessGate from "./components/AccessGate.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import PortalShell from "./components/PortalShell.jsx";
import { LEGACY_REDIRECTS } from "./portal/destinations.js";
import { usePortal } from "./portal/PortalContext.jsx";
import AccountsScreen from "./screens/AccountsScreen.jsx";
import AppealDetailScreen from "./screens/AppealDetailScreen.jsx";
import AppealsScreen from "./screens/AppealsScreen.jsx";
import AudienceScreen from "./screens/AudienceScreen.jsx";
import GrowthScreen from "./screens/GrowthScreen.jsx";
import AuditScreen from "./screens/AuditScreen.jsx";
import BackerCodesScreen from "./screens/BackerCodesScreen.jsx";
import BugReportDetailScreen from "./screens/BugReportDetailScreen.jsx";
import BugReportsScreen from "./screens/BugReportsScreen.jsx";
import ContentDetailScreen from "./screens/ContentDetailScreen.jsx";
import ControlPlaneScreen from "./screens/ControlPlaneScreen.jsx";
import OperationsScreen from "./screens/OperationsScreen.jsx";
import IncidentsScreen from "./screens/IncidentsScreen.jsx";
import AutomationScreen from "./screens/AutomationScreen.jsx";
import VersesScreen from "./screens/VersesScreen.jsx";
import ObservabilityScreen from "./screens/ObservabilityScreen.jsx";
import IntelligenceScreen from "./screens/IntelligenceScreen.jsx";
import DashboardScreen from "./screens/DashboardScreen.jsx";
import EmergencyScreen from "./screens/EmergencyScreen.jsx";
import FeedbackDetailScreen from "./screens/FeedbackDetailScreen.jsx";
import FeedbackScreen from "./screens/FeedbackScreen.jsx";
import GateScreen from "./screens/GateScreen.jsx";
import PerformanceScreen from "./screens/PerformanceScreen.jsx";
import PolicyScreen from "./screens/PolicyScreen.jsx";
import QueueScreen from "./screens/QueueScreen.jsx";
import ReadinessScreen from "./screens/ReadinessScreen.jsx";
import ReportsScreen from "./screens/ReportsScreen.jsx";
import SafetyScreen from "./screens/SafetyScreen.jsx";
import CloudflareNoticeScreen from "./screens/CloudflareNoticeScreen.jsx";
import ReservationsScreen from "./screens/ReservationsScreen.jsx";
import SettingsScreen from "./screens/SettingsScreen.jsx";
import SupportServicesScreen from "./screens/SupportServicesScreen.jsx";
import SystemScreen from "./screens/SystemScreen.jsx";
import TransparencyScreen from "./screens/TransparencyScreen.jsx";
import DeletionRequestsScreen from "./screens/DeletionRequestsScreen.jsx";
import StoreRevocationsScreen from "./screens/StoreRevocationsScreen.jsx";
import TakedownRequestsScreen from "./screens/TakedownRequestsScreen.jsx";
import HeldTextsScreen from "./screens/HeldTextsScreen.jsx";
import UserDetailScreen from "./screens/UserDetailScreen.jsx";
import UsersScreen from "./screens/UsersScreen.jsx";
import UptimeScreen from "./screens/UptimeScreen.jsx";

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
        <Route path="/safety" element={<AccessGate anyOf={["view_child_safety_cases"]}><SafetyScreen /></AccessGate>} />
        <Route path="/cloudflare-notice" element={<AccessGate anyOf={["record_cloudflare_csam_notice"]}><CloudflareNoticeScreen /></AccessGate>} />
        <Route path="/takedown-requests" element={<AccessGate anyOf={["view_takedown_requests"]}><TakedownRequestsScreen /></AccessGate>} />
        <Route path="/held-texts" element={<AccessGate anyOf={["view_held_texts"]}><HeldTextsScreen /></AccessGate>} />
        <Route path="/appeals" element={<AccessGate anyOf={["review_appeals"]}><AppealsScreen /></AccessGate>} />
        <Route path="/appeals/:appealId" element={<AccessGate anyOf={["review_appeals"]}><AppealDetailScreen /></AccessGate>} />
        <Route path="/users" element={<AccessGate anyOf={["view_user_history"]}><UsersScreen /></AccessGate>} />
        <Route path="/users/:userId" element={<AccessGate anyOf={["view_user_history"]}><UserDetailScreen /></AccessGate>} />
        <Route path="/deletion-requests" element={<AccessGate anyOf={["verify_account_deletion"]}><DeletionRequestsScreen /></AccessGate>} />
        <Route path="/store-revocations" element={<AccessGate anyOf={["apply_store_age_revocations"]}><StoreRevocationsScreen /></AccessGate>} />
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
        <Route path="/system" element={<AccessGate anyOf={["configure_signup_mode", "configure_waitlist_url", "configure_backer_claim_mode", "configure_email_sender_mode"]}><SystemScreen /></AccessGate>} />
        <Route path="/reservations" element={<AccessGate anyOf={["view_username_reservations", "execute_username_confirmation_blast", "execute_username_reopen_blast"]}><ReservationsScreen /></AccessGate>} />
        <Route path="/backer-codes" element={<AccessGate anyOf={["view_backer_fulfillment", "generate_backer_code_batch", "grant_backer_badge_manual"]}><BackerCodesScreen /></AccessGate>} />
        <Route path="/growth" element={<AccessGate anyOf={["view_platform_growth"]}><GrowthScreen /></AccessGate>} />
        <Route path="/audience" element={<AccessGate anyOf={["view_platform_audience"]}><AudienceScreen /></AccessGate>} />
        <Route path="/readiness" element={<AccessGate anyOf={["view_platform_health"]}><ReadinessScreen /></AccessGate>} />
        <Route path="/uptime" element={<AccessGate anyOf={["view_platform_health"]}><UptimeScreen /></AccessGate>} />
        <Route path="/support-services" element={<AccessGate anyOf={["view_support_services"]}><SupportServicesScreen /></AccessGate>} />
        {/* R4 / F-39 — Control Plane and Operations were two sidebar entries
            onto the same 44-operation catalog. One destination now, with three
            views: the run console, the full registry and contracts, and the run
            history. The old `/control-plane` URL still resolves — see
            LEGACY_REDIRECTS below. */}
        <Route path="/operations" element={<AccessGate anyOf={["view_control_plane"]}><OperationsScreen /></AccessGate>} />
        <Route path="/operations/registry" element={<AccessGate anyOf={["view_control_plane"]}><ControlPlaneScreen /></AccessGate>} />
        <Route path="/operations/runs" element={<AccessGate anyOf={["view_control_plane"]}><OperationsScreen view="runs" /></AccessGate>} />
        <Route path="/verses" element={<AccessGate anyOf={["view_verse_envelope"]}><VersesScreen /></AccessGate>} />
        <Route path="/incidents" element={<AccessGate anyOf={["view_platform_incidents"]}><IncidentsScreen /></AccessGate>} />
        <Route path="/automation" element={<AccessGate anyOf={["view_automation_policies"]}><AutomationScreen /></AccessGate>} />
        <Route path="/control-plane/intelligence/economics" element={<AccessGate anyOf={["view_intelligence_economics"]}><IntelligenceScreen view="economics" /></AccessGate>} />
        <Route path="/control-plane/intelligence/reliability" element={<AccessGate anyOf={["view_intelligence_economics"]}><IntelligenceScreen view="reliability" /></AccessGate>} />
        <Route path="/control-plane/intelligence/routing" element={<AccessGate anyOf={["view_intelligence_economics"]}><IntelligenceScreen view="routing" /></AccessGate>} />
        <Route path="/control-plane/intelligence/health" element={<AccessGate anyOf={["view_intelligence_economics"]}><IntelligenceScreen view="health" /></AccessGate>} />
        <Route path="/control-plane/intelligence/accounting" element={<AccessGate anyOf={["view_intelligence_economics"]}><IntelligenceScreen view="accounting" /></AccessGate>} />
        {/* `/control-plane/health` and `/control-plane/systems` were two routes
            and two sub-nav chips calling the same endpoint and rendering the
            same component with the same props. One canonical view; the other
            path redirects. */}
        <Route path="/control-plane/systems" element={<AccessGate anyOf={["view_control_plane"]}><ObservabilityScreen view="systems" /></AccessGate>} />
        <Route path="/control-plane/systems/:systemId" element={<AccessGate anyOf={["view_control_plane"]}><ObservabilityScreen view="system" /></AccessGate>} />
        <Route path="/control-plane/observer" element={<AccessGate anyOf={["view_control_plane"]}><ObservabilityScreen view="observer" /></AccessGate>} />
        <Route path="/control-plane/observations" element={<AccessGate anyOf={["view_control_plane"]}><ObservabilityScreen view="observations" /></AccessGate>} />
        <Route path="/control-plane/anomalies" element={<AccessGate anyOf={["view_control_plane"]}><ObservabilityScreen view="anomalies" /></AccessGate>} />
        <Route path="/control-plane/anomalies/:anomalyId" element={<AccessGate anyOf={["view_control_plane"]}><ObservabilityScreen view="anomaly" /></AccessGate>} />
        <Route path="/control-plane/analyses" element={<AccessGate anyOf={["view_control_plane"]}><ObservabilityScreen view="analyses" /></AccessGate>} />
        <Route path="/control-plane/reports" element={<AccessGate anyOf={["view_control_plane"]}><ObservabilityScreen view="reports" /></AccessGate>} />
        <Route path="/control-plane/recommendations" element={<AccessGate anyOf={["view_control_plane"]}><ObservabilityScreen view="recommendations" /></AccessGate>} />
        <Route path="/settings" element={<SettingsScreen />} />

        {/* Every URL that existed before this pass still resolves. Declared
            once in the destination index so a renamed destination cannot
            silently break a bookmark, and walked by `verify-r4.mjs`. */}
        {LEGACY_REDIRECTS.map(({ from, to }) => (
          <Route key={from} path={from} element={<Navigate to={to} replace />} />
        ))}
      </Route>
      <Route path="*" element={<Navigate to={isAuthenticated ? "/dashboard" : "/"} replace />} />
    </Routes>
  );
}
