import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ApiError, api, bootstrapCsrf, clearCsrfToken, setApiHandlers } from "../lib/api.js";

const PortalContext = createContext(null);

function waitForMinimumDelay(startedAt, minimumMs = 300) {
  const remaining = minimumMs - (Date.now() - startedAt);
  if (remaining <= 0) return Promise.resolve();
  return new Promise((resolve) => window.setTimeout(resolve, remaining));
}

export function PortalProvider({ children }) {
  const [bootState, setBootState] = useState("booting");
  const [account, setAccount] = useState(null);
  const [availableActions, setAvailableActions] = useState([]);
  const [maintenanceMessage, setMaintenanceMessage] = useState("");
  const [loginFailures, setLoginFailures] = useState(0);

  const clearSession = useCallback(() => {
    setAccount(null);
    setAvailableActions([]);
    setBootState("unauthenticated");
    clearCsrfToken();
  }, []);

  const hydrateSession = useCallback(async () => {
    const payload = await api.get("/auth/me", { suppressUnauthorized: true });
    setAccount(payload?.account || null);
    setAvailableActions(Array.isArray(payload?.availableActions) ? payload.availableActions : []);
    setBootState("authenticated");
    return payload;
  }, []);

  const bootstrap = useCallback(async () => {
    setBootState((current) => (current === "authenticated" ? current : "booting"));

    try {
      await bootstrapCsrf({ force: true });
    } catch {
      clearCsrfToken();
    }

    try {
      await hydrateSession();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setBootState("unauthenticated");
        return;
      }

      setBootState("unauthenticated");
    }
  }, [hydrateSession]);

  useEffect(() => {
    setApiHandlers({
      onUnauthorized: () => {
        clearSession();
      },
      onMaintenance: (message) => {
        setMaintenanceMessage(message || "Platform maintenance is active.");
      },
    });

    bootstrap();

    return () => {
      setApiHandlers({
        onUnauthorized: null,
        onMaintenance: null,
      });
    };
  }, [bootstrap, clearSession]);

  const login = useCallback(
    async (credentials) => {
      if (loginFailures >= 5) {
        throw new ApiError("Account temporarily locked.", { status: 401 });
      }

      const startedAt = Date.now();
      await bootstrapCsrf({ force: true });

      try {
        await api.post("/auth/login", credentials, { suppressUnauthorized: true });
        await waitForMinimumDelay(startedAt);
        setLoginFailures(0);
        await hydrateSession();
      } catch (error) {
        await waitForMinimumDelay(startedAt);
        setLoginFailures((current) => current + 1);
        throw error;
      }
    },
    [hydrateSession, loginFailures],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout", {}, { suppressUnauthorized: true });
    } catch {
      // Ignore logout failures and clear local state.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      account,
      availableActions,
      bootState,
      loginFailures,
      maintenanceMessage,
      isAuthenticated: bootState === "authenticated" && !!account,
      can(action) {
        return availableActions.includes(action);
      },
      hasAnyAction(actions = []) {
        return actions.some((action) => availableActions.includes(action));
      },
      clearMaintenance() {
        setMaintenanceMessage("");
      },
      login,
      logout,
      refreshSession: hydrateSession,
      refreshCsrf: bootstrapCsrf,
    }),
    [account, availableActions, bootState, hydrateSession, login, loginFailures, logout, maintenanceMessage],
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const context = useContext(PortalContext);
  if (!context) {
    throw new Error("usePortal must be used within PortalProvider");
  }
  return context;
}
