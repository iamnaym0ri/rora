// Channel Hub Switchboard — FIXTURE-ONLY composer harness entry (R4B §23).
//
// TEST-ONLY. Mounted only by switchboard-composer-harness.html (a dev-server
// page that is NOT a `vite build` input). This module and everything it imports
// must never be reachable from src/main.jsx or any production route.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ComposerHarnessApp from "./ComposerHarnessApp.jsx";

createRoot(document.getElementById("sbw-composer-harness-root")).render(
  <StrictMode>
    <ComposerHarnessApp />
  </StrictMode>,
);
