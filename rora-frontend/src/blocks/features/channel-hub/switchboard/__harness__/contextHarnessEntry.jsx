// Channel Hub Switchboard — FIXTURE-ONLY R5B context harness entry (Phase 4A-R5B).
//
// TEST-ONLY. Mounted only by switchboard-context-harness.html (a dev-server page
// that is NOT a `vite build` input). This module and everything it imports must
// never be reachable from src/main.jsx or any production route.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import ContextHarnessApp from "./ContextHarnessApp.jsx";

createRoot(document.getElementById("sbw-context-harness-root")).render(
  <StrictMode>
    <BrowserRouter>
      <ContextHarnessApp />
    </BrowserRouter>
  </StrictMode>,
);
