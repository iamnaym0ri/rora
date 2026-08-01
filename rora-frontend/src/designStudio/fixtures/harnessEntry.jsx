// Variant Layer — Design Studio DS-R3 — harness entry.
//
// Mounted only by `designStudioHarness.html`, which is not listed as a Vite
// build input. No production entry point imports this file, and nothing here
// reaches a router, a provider, a transport or a Command surface.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { DesignStudioHarnessApp } from "./DesignStudioHarnessApp.jsx";

const container = document.getElementById("design-studio-harness-root");
createRoot(container).render(
  <StrictMode>
    <DesignStudioHarnessApp />
  </StrictMode>,
);
