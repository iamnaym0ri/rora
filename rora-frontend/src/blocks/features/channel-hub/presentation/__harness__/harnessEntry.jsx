// Channel Hub alternative layouts — FIXTURE-ONLY harness entry.
//
// TEST-ONLY. Mounted only by channel-hub-layouts-harness.html, a dev-server page
// that is NOT a `vite build` input. This module and everything it imports must
// never be reachable from src/main.jsx or any production route.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import ChannelHubLayoutsHarnessApp from "./ChannelHubLayoutsHarnessApp.jsx";

createRoot(document.getElementById("chx-harness-root")).render(
  <StrictMode>
    <BrowserRouter>
      <ChannelHubLayoutsHarnessApp />
    </BrowserRouter>
  </StrictMode>,
);
