// FIXTURE_ONLY entry point. Not referenced by production modules and not a
// Vite production build input.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import OperationalTelemetryHarness from "./OperationalTelemetryHarness.jsx";

createRoot(document.getElementById("operational-telemetry-harness-root")).render(
  <StrictMode>
    <OperationalTelemetryHarness />
  </StrictMode>,
);
