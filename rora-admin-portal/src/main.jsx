import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { PortalProvider } from "./portal/PortalContext.jsx";
import { PortalLiveProvider } from "./portal/PortalLiveContext.jsx";
import { getPortalBasePath } from "./lib/runtime.js";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter basename={getPortalBasePath() || undefined}>
      <PortalProvider>
        {/* R6 — one live connection for the whole portal, inside the session
            provider so it can stop the moment the identity changes. */}
        <PortalLiveProvider>
          <App />
        </PortalLiveProvider>
      </PortalProvider>
    </BrowserRouter>
  </StrictMode>,
);
