import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { clearPortalAppearance, imageFileToSquareDataUrl, readPortalAppearance, writePortalAppearance } from "../lib/appearance.js";
import { ApiError, api, bootstrapCsrf, clearCsrfToken, setApiHandlers } from "../lib/api.js";
import { clearAccountDirectoryCache, setAccountDirectoryOwner } from "../lib/accountDirectory.js";
import { DEFAULT_SESSION_DURATION_MS } from "../lib/constants.js";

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
  const [sessionExpiresAt, setSessionExpiresAt] = useState(0);
  const [appearance, setAppearance] = useState({
    profilePhoto: "",
    backgroundImage: "",
    backgroundOpacity: 0.85,
  });

  const clearSession = useCallback(() => {
    setAccount(null);
    setAvailableActions([]);
    setBootState("unauthenticated");
    setSessionExpiresAt(0);
    clearCsrfToken();
    // F-26 — the account directory is session-scoped. Logout, a revoked
    // session and an identity change all empty it, so a cached list of
    // privileged accounts never outlives the session allowed to see it.
    clearAccountDirectoryCache();
  }, []);

  const hydrateSession = useCallback(async () => {
    const payload = await api.get("/auth/me", { suppressUnauthorized: true });
    setAccountDirectoryOwner(payload?.account?.id || "");
    setAccount(payload?.account || null);
    setAvailableActions(Array.isArray(payload?.availableActions) ? payload.availableActions : []);
    setBootState("authenticated");
    setSessionExpiresAt(Date.now() + DEFAULT_SESSION_DURATION_MS);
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

  useEffect(() => {
    if (account?.tier === "root" && account?.id) {
      setAppearance(readPortalAppearance(account.id));
      return;
    }

    setAppearance({
      profilePhoto: "",
      backgroundImage: "",
      backgroundOpacity: 0.85,
    });
  }, [account?.id, account?.tier]);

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

  const updateAppearance = useCallback(
    async (nextUpdates = {}) => {
      if (account?.tier !== "root" || !account?.id) return;
      const merged = {
        ...appearance,
        ...nextUpdates,
      };
      setAppearance(merged);
      writePortalAppearance(account.id, merged);
    },
    [account?.id, account?.tier, appearance],
  );

  const setProfilePhotoFromFile = useCallback(
    async (file) => {
      if (!file || account?.tier !== "root" || !account?.id) return;
      const profilePhoto = await imageFileToSquareDataUrl(file, { size: 256, quality: 0.82 });
      await updateAppearance({ profilePhoto });
    },
    [account?.id, account?.tier, updateAppearance],
  );

  const setBackgroundFromFile = useCallback(
    async (file) => {
      if (!file || account?.tier !== "root" || !account?.id) return;
      const backgroundImage = await imageFileToSquareDataUrl(file, { size: 1600, quality: 0.86 });
      await updateAppearance({ backgroundImage });
    },
    [account?.id, account?.tier, updateAppearance],
  );

  const resetAppearance = useCallback(() => {
    if (account?.tier !== "root" || !account?.id) return;
    clearPortalAppearance(account.id);
    setAppearance({
      profilePhoto: "",
      backgroundImage: "",
      backgroundOpacity: 0.85,
    });
  }, [account?.id, account?.tier]);

  const value = useMemo(
    () => ({
      account,
      availableActions,
      bootState,
      loginFailures,
      maintenanceMessage,
      sessionExpiresAt,
      appearance,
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
      setProfilePhotoFromFile,
      clearProfilePhoto() {
        updateAppearance({ profilePhoto: "" });
      },
      setBackgroundFromFile,
      setBackgroundOpacity(backgroundOpacity) {
        updateAppearance({ backgroundOpacity });
      },
      clearBackgroundImage() {
        updateAppearance({ backgroundImage: "" });
      },
      resetAppearance,
    }),
    [
      account,
      appearance,
      availableActions,
      bootState,
      hydrateSession,
      login,
      loginFailures,
      logout,
      maintenanceMessage,
      resetAppearance,
      sessionExpiresAt,
      setBackgroundFromFile,
      setProfilePhotoFromFile,
      updateAppearance,
    ],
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

