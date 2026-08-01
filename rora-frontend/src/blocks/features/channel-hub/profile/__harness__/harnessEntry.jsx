// FIXTURE_ONLY entry point for the Channel Hub Profile Overlay harness.
// Not referenced by any production module and not a `vite build` input.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ProfileHarnessApp from "./ProfileHarnessApp.jsx";
import "./profileHarness.css";

createRoot(document.getElementById("chp-harness-root")).render(
  <StrictMode>
    <ProfileHarnessApp />
  </StrictMode>,
);
