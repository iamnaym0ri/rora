// Channel Hub Switchboard — FIXTURE-ONLY harness entry (Phase 4A-R3A).
//
// TEST-ONLY. Mounted only by switchboard-harness.html (a dev-server page that is
// NOT a `vite build` input). This module and everything it imports must never
// be reachable from src/main.jsx or any production route.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import SwitchboardHarnessApp from "./SwitchboardHarnessApp.jsx";

createRoot(document.getElementById("sbw-harness-root")).render(
  <StrictMode>
    <BrowserRouter>
      <SwitchboardHarnessApp />
    </BrowserRouter>
  </StrictMode>,
);
