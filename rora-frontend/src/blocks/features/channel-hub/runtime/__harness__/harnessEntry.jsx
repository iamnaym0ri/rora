import { createRoot } from "react-dom/client";
import SwitchboardIntegrationHarnessApp from "./SwitchboardIntegrationHarnessApp.jsx";

// Present the production route shape while retaining this test-only document.
// History API replacement does not navigate or reload the Vite harness.
if (window.location.pathname.endsWith("/switchboard-integration-harness.html")) {
  window.history.replaceState(
    window.history.state,
    "",
    `/verse/fixture-workshop/messages${window.location.search}`,
  );
}

createRoot(document.getElementById("r3b-integration-root")).render(
  <SwitchboardIntegrationHarnessApp />,
);
