import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { clearPortalAppearance, imageFileToSquareDataUrl, readPortalAppearance, writePortalAppearance } from "../lib/appearance.js";
import { ApiError, api, bootstrapCsrf, clearCsrfToken, setApiHandlers } from "../lib/api.js";
import { clearAccountDirectoryCache, setAccountDirectoryOwner } from "../lib/accountDirectory.js";
import { DEFAULT_SESSION_DURATION_MS } from "../lib/constants.js";
import { describeLoginFailure, LOGIN_ATTEMPTS_PAUSED } from "../lib/loginFailure.js";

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
  const [sessionCheckFailure, setSessionCheckFailure] = useState(null);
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
    setSessionCheckFailure(null);
    clearCsrfToken();
    // F-26 — the account directory is session-scoped. Logout, a revoked
    // session and an identity change all empty it, so a cached list of
    // privileged accounts never outlives the session allowed to see it.
    clearAccountDirectoryCache();
  }, []);

  const hydrateSession = useCallback(async () => {
    const payload = await api.get("/auth/me", { suppressUnauthorized: true, suppressMaintenance: true });
    setAccountDirectoryOwner(payload?.account?.id || "");
    setAccount(payload?.account || null);
    setAvailableActions(Array.isArray(payload?.availableActions) ? payload.availableActions : []);
    setBootState("authenticated");
    setSessionExpiresAt(Date.now() + DEFAULT_SESSION_DURATION_MS);
    return payload;
  }, []);

  const bootstrap = useCallback(async () => {
    setBootState((current) => (current === "authenticated" ? current : "booting"));
    setSessionCheckFailure(null);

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

      setSessionCheckFailure(describeLoginFailure(error, "session-check"));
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
        throw new ApiError(LOGIN_ATTEMPTS_PAUSED, { status: 401, code: "local_login_limit" });
      }

      const startedAt = Date.now();
      let loginStage = "csrf";

      try {
        await bootstrapCsrf({ force: true });
        loginStage = "credentials";
        await api.post("/auth/login", credentials, { suppressUnauthorized: true, suppressMaintenance: true });
        await waitForMinimumDelay(startedAt);
        setLoginFailures(0);
        loginStage = "session";
        await hydrateSession();
      } catch (error) {
        await waitForMinimumDelay(startedAt);
        const failure = describeLoginFailure(error, loginStage);
        if (failure.credentialFailure) setLoginFailures((current) => current + 1);
        // The POST already issued a session cookie. If its verification is
        // unavailable, retry that read instead of submitting credentials again.
        if (loginStage === "session" && error?.status !== 401) setSessionCheckFailure(failure);
        // Carry only the classification to the screen; credentials and raw
        // dependency payloads never become user-facing error messages.
        throw Object.assign(new Error(failure.message), { loginFailure: failure });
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
      sessionCheckFailure,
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
      retrySessionCheck: bootstrap,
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
      sessionCheckFailure,
      bootstrap,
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

