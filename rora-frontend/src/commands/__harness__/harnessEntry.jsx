// FIXTURE_ONLY entry point for the Command Panel execution harness.
// Not referenced by any production module and not a `vite build` input.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "react-hot-toast";
import CommandExecutionHarness from "./CommandExecutionHarness.jsx";

createRoot(document.getElementById("cx-harness-root")).render(
  <StrictMode>
    <CommandExecutionHarness />
    <Toaster toastOptions={{ duration: 4000 }} />
  </StrictMode>,
);
