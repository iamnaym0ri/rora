import InfoLink from "../../pages/legal/InfoLink.jsx";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, LogOut, RefreshCcw } from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "../../useAuth.js";
import axios from "../../axios.jsx";
import SettingsChipsInput from "./components/SettingsChipsInput.jsx";
import SettingsErrorBanner from "./components/SettingsErrorBanner.jsx";
import SettingsPolicyNotice from "./components/SettingsPolicyNotice.jsx";
import SettingsFooterBar from "./components/SettingsFooterBar.jsx";
import SettingsLayout from "./components/SettingsLayout.jsx";
import SettingsRail from "./components/SettingsRail.jsx";
import SettingsRow from "./components/SettingsRow.jsx";
import SettingsProviderRow from "./components/SettingsProviderRow.jsx";
import SettingsSectionCard from "./components/SettingsSectionCard.jsx";
import SettingsSelect from "./components/SettingsSelect.jsx";
import SettingsParentLink from "./components/SettingsParentLink.jsx";
import SettingsSupportSection from "./components/SettingsSupportSection.jsx";
import SettingsSessionSection from "./components/SettingsSessionSection.jsx";
import SettingsBlockedUsers from "./components/SettingsBlockedUsers.jsx";
import SettingsDangerZone from "./components/SettingsDangerZone.jsx";
import SettingsTextInput from "./components/SettingsTextInput.jsx";
import SettingsToggle from "./components/SettingsToggle.jsx";
import SettingsEmailDigest from "./components/SettingsEmailDigest.jsx";
import SettingsPush from "./components/SettingsPush.jsx";
import SettingsEmailInput from "./components/SettingsEmailInput.jsx";
import SettingsUsernameInput from "./components/SettingsUsernameInput.jsx";
import SettingsVerseInstanceSelect from "./components/SettingsVerseInstanceSelect.jsx";
import SettingsUserAllowlist from "./components/SettingsUserAllowlist.jsx";
import { settingRestriction } from "./settingRestrictions.js";
import useMainSettings from "./hooks/useMainSettings.js";
import { describeOAuthError, describeConnectSuccess } from "../utils/oauthErrorCopy.js";
import { isNativeTrial } from "../../platform/native.js";
import { startMobileOAuth, isMobileOAuthCancel, MOBILE_OAUTH_SETTLED } from "../../platform/mobileOAuth.js";
import { useDismissLayer } from "../../platform/useDismissLayer.js";
import LoadingState from "../../components/LoadingState.jsx";
import {
  composeVerseTokens,
  getRenderableSections,
  getSectionDefinitions,
  shouldRenderField,
  STORED_ONLY_POLICY,
} from "./settingsRegistry.js";
import { buildBackendUrl } from "../utils/backendUrl.js";
import { AUTH_PROVIDER_FLAGS, isAuthProviderEnabled } from "../utils/authProviders.js";
import useMobileViewport from "../mobile/useMobileViewport.js";
import { useSwipeBack } from "../mobile/swipeGestures.js";
import "../main.css";

/**
 * OAuth verification checklist:
 * - Login/Register OAuth buttons must use `/rora/main/auth/{provider}/start`.
 * - Settings connect buttons must use `/rora/main/auth/connect/{provider}/start`.
 * - Backend OAUTH_REDIRECT_* envs should be absolute frontend URLs.
 * - Frontend backend origin (VITE_BACKEND_URL) must match callback backend origin.
 */
const CONNECTED_ACCOUNTS_SECTION = {
  key: "connectedAccounts",
  label: "Connected Accounts",
};

// Release 2.2.19 (owner item 19): the platform-wide block list moved here from Verse Settings, beside Privacy.
const BLOCKED_USERS_SECTION = {
  key: "blockedUsers",
  label: "Blocked Users",
};

const BACKER_BADGE_SECTION = {
  key: "backerBadge",
  label: "Backer Badge",
};

const BACKER_PRIVILEGES_SECTION = {
  key: "backerPrivileges",
  label: "Backer Privileges",
};

const LEGAL_SECTION = {
  key: "legal",
  label: "Legal",
};

const SUPPORT_SECTION = {
  key: "support",
  label: "Support",
};

const SESSION_SECTION = {
  key: "session",
  label: "Sessions & Password",
};

const DANGER_SECTION = {
  key: "danger",
  label: "Account Lifecycle",
};

function formatTime(value) {
  if (!value) return "Never";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString();
}

function buildBadges(field) {
  const badges = [];
  if (field.enforced) {
    badges.push({ variant: "enforced", label: "Enforced" });
  }
  if (field.uiPreference) {
    badges.push({ variant: "ui", label: "UI preference" });
  }
  if (field.readOnly) {
    badges.push({ variant: "muted", label: "Read only" });
  }
  return badges;
}

export default function SettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, refreshUser } = useAuth();
  const { isPhone } = useMobileViewport();
  const renderableSections = useMemo(() => getRenderableSections(), []);
  const {
    loading,
    saving,
    loadError,
    errors,
    meta,
    lastSavedAt,
    draftSettings,
    dirtySections,
    hasDirty,
    verseOptions,
    setFieldValue,
    setVerseSelection,
    discardChanges,
    saveChanges,
    reload,
  } = useMainSettings({ user });

  const railSections = useMemo(
    () => [
      ...renderableSections.flatMap((section) => [
        { key: section.key, label: section.label },
        ...(section.key === "privacy" ? [BLOCKED_USERS_SECTION] : []),
      ]),
      BACKER_BADGE_SECTION,
      ...(user?.isBacker ? [BACKER_PRIVILEGES_SECTION] : []),
      { key: "parentLink", label: "Parent links" },
      SUPPORT_SECTION,
      LEGAL_SECTION,
      CONNECTED_ACCOUNTS_SECTION,
      SESSION_SECTION,
      DANGER_SECTION,
    ],
    [renderableSections, user?.isBacker]
  );
  const [activeSection, setActiveSection] = useState(railSections[0]?.key || "account");
  const [phoneSectionKey, setPhoneSectionKey] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [backerCode, setBackerCode] = useState("");
  const [backerRedeemStatus, setBackerRedeemStatus] = useState(""); // "", "loading", "success", "error"
  const [backerRedeemMessage, setBackerRedeemMessage] = useState("");
  const [backerAdsSaving, setBackerAdsSaving] = useState(false);
  const [backerAdsDisabled, setBackerAdsDisabled] = useState(Boolean(user?.backerAdsDisabled));
  const [connectingProvider, setConnectingProvider] = useState("");
  const [disconnectingProvider, setDisconnectingProvider] = useState("");
  // Set right after a successful link, so the visibility question is asked at
  // the one moment the person is actually thinking about this connection.
  const [justConnected, setJustConnected] = useState("");
  const [visibilitySaving, setVisibilitySaving] = useState(false);
  const [linkedAccounts, setLinkedAccounts] = useState(() => ({
    google: { connected: false, connectedAt: null, email: null },
    discord: { connected: false, connectedAt: null, email: null },
    apple: { connected: false, connectedAt: null, email: null },
  }));
  const [loadingLinkedAccounts, setLoadingLinkedAccounts] = useState(true);
  const [linkedAccountsError, setLinkedAccountsError] = useState("");
  const [linkedAccountsLoaded, setLinkedAccountsLoaded] = useState(false);
  const linkedRequestRef = useRef(0);
  const pendingConnectionRef = useRef(null);
  const linkedUserRef = useRef(user?.id);
  linkedUserRef.current = user?.id;
  const [refreshingLinkedAccounts, setRefreshingLinkedAccounts] = useState(false);
  const [linkedAccountsNotice, setLinkedAccountsNotice] = useState(
    "Connected account status is synced from server state."
  );

  // The audience for linked accounts. Defaults public — which accounts you have
  // connected is identity, and the whole point of showing it is that other
  // people can see it. Behaviour (Spotify listening) keeps its own self-by-
  // default key, `connectorActivityVisibility`.
  const linkedAccountsVisibility = String(
    draftSettings?.privacy?.linkedAccountsVisibility || "self"
  ).toLowerCase();

  const setLinkedAccountsVisibility = useCallback(async (value) => {
    if (visibilitySaving) return;
    setVisibilitySaving(true);
    try {
      await axios.patch("/rora/main/settings", {
        section: "privacy",
        updates: { linkedAccountsVisibility: value },
      }, {headers:{"X-Rora-Privacy-Choice":"v1"}});
      await reload();
      toast.success(
        value === "public"
          ? "Linked accounts are visible on your profile."
          : value === "friends"
            ? "Only your friends can see your linked accounts."
            : "Your linked accounts are private.",
      );
      setJustConnected("");
    } catch (err) {
      toast.error(
        String(err?.response?.data?.message || "Couldn't update that. Try again."),
      );
    } finally {
      setVisibilitySaving(false);
    }
  }, [reload, visibilitySaving]);

  const sectionRefs = useRef(new Map());
  const contentScrollerRef = useRef(null);

  const registerSectionRef = useCallback((sectionKey, node) => {
    if (node) {
      sectionRefs.current.set(sectionKey, node);
      return;
    }
    sectionRefs.current.delete(sectionKey);
  }, []);

  const selectSettingsSection = useCallback((sectionKey) => {
    setActiveSection(sectionKey);
    if (isPhone) {
      setPhoneSectionKey(sectionKey);
      return;
    }

    const node = sectionRefs.current.get(sectionKey);
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [isPhone]);

  // Deep link: /settings?section=connectedAccounts opens straight on that
  // section. The profile's "Connect Discord" button sends people here, and
  // dropping them at the top of a long settings page to hunt for the control
  // would waste the redirect.
  //
  // Runs once per section value, and strips the param afterwards so a later
  // manual navigation isn't yanked back to the same place.
  const consumedSectionDeepLink = useRef("");
  useEffect(() => {
    const params = new URLSearchParams(location.search || "");
    const requested = String(params.get("section") || "").trim();
    if (!requested) return;
    if (consumedSectionDeepLink.current === requested) return;
    if (!railSections.some((section) => section.key === requested)) return;
    // The sections only mount once the settings have loaded; a link consumed
    // before that would select the section in the rail and scroll nowhere.
    if (loading) return;

    consumedSectionDeepLink.current = requested;
    selectSettingsSection(requested);

    params.delete("section");
    const nextSearch = params.toString();
    navigate(
      { pathname: location.pathname, search: nextSearch ? `?${nextSearch}` : "" },
      { replace: true }
    );
  }, [loading, location.pathname, location.search, navigate, railSections, selectSettingsSection]);

  useEffect(() => {
    if (!isPhone && phoneSectionKey) {
      setPhoneSectionKey("");
    }
  }, [isPhone, phoneSectionKey]);

  useEffect(() => {
    if (!isPhone) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const body = contentScrollerRef.current?.closest?.(".main-settings-body");
      body?.scrollTo?.({ top: 0, behavior: "auto" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isPhone, phoneSectionKey]);

  useEffect(() => {
    if (railSections.some((section) => section.key === activeSection)) return;
    const fallback = railSections[0]?.key || "account";
    setActiveSection(fallback);
    setPhoneSectionKey("");
  }, [activeSection, railSections]);

  useEffect(() => {
    if (isPhone) return undefined;
    if (typeof window === "undefined" || typeof window.IntersectionObserver !== "function") {
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top);
        if (visible.length === 0) return;

        const sectionKey = visible[0].target.getAttribute("data-settings-section");
        if (sectionKey) setActiveSection(sectionKey);
      },
      {
        root: contentScrollerRef.current || null,
        rootMargin: "-18% 0px -65% 0px",
        threshold: [0.12, 0.3, 0.55],
      }
    );

    for (const node of sectionRefs.current.values()) {
      observer.observe(node);
    }

    return () => observer.disconnect();
  }, [isPhone, loading, loadError, railSections.length]);

  const applyLinkedProviderSnapshot = useCallback((providers) => {
    const source = providers && typeof providers === "object" ? providers : {};
    setLinkedAccounts({
      google: {
        connected: source?.google?.connected === true,
        connectedAt: source?.google?.connectedAt || null,
        email: source?.google?.email || null,
      },
      apple: {
        // Present only when the server says Apple is configured; absent stays
        // absent rather than rendering a control that cannot complete.
        connected: source?.apple?.connected === true,
        connectedAt: source?.apple?.connectedAt || null,
        email: source?.apple?.email || null,
        accountId: source?.apple?.accountId || null,
        available: Boolean(source?.apple),
      },
      discord: {
        connected: source?.discord?.connected === true,
        connectedAt: source?.discord?.connectedAt || null,
        email: source?.discord?.email || null,
        accountId: source?.discord?.accountId || null,
      },
    });
  }, []);

  const loadConnectedAccounts = useCallback(async () => {
    const request = ++linkedRequestRef.current;
    const userId = user?.id;
    const current = () => request === linkedRequestRef.current && userId === linkedUserRef.current;
    if (!userId) return null;
    setLoadingLinkedAccounts(true);
    setLinkedAccountsError("");
    try {
      const response = await axios.get("/rora/main/auth/connect/status");
      if (!current()) return null;
      const providers = response?.data?.providers;
      if (!providers || typeof providers.discord?.connected !== "boolean") throw new Error("invalid_connection_status");
      applyLinkedProviderSnapshot(providers);
      setLinkedAccountsLoaded(true);
      return providers;
    } catch (error) {
      if (current()) {
        const message = error?.response?.data?.message || "Could not check connected accounts. Try Refresh.";
        setLinkedAccountsError(message);
        setLinkedAccountsNotice(message);
      }
      return null;
    } finally {
      if (current()) setLoadingLinkedAccounts(false);
    }
  }, [user?.id, applyLinkedProviderSnapshot]);

  useEffect(() => {
    applyLinkedProviderSnapshot({});
    const requests = linkedRequestRef;
    setLinkedAccountsLoaded(false);
    setJustConnected(null);
    pendingConnectionRef.current = null;
    setConnectingProvider("");
    void loadConnectedAccounts();
    const refresh = () => { void loadConnectedAccounts(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      requests.current++;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [loadConnectedAccounts, applyLinkedProviderSnapshot]);

  useEffect(() => {
    const pending = pendingConnectionRef.current;
    if (!pending || loadingLinkedAccounts || !linkedAccountsLoaded || linkedAccountsError
      || pending.userId !== linkedUserRef.current) return;
    pendingConnectionRef.current = null;
    if (linkedAccounts[pending.provider]?.connected !== true) {
      setLinkedAccountsNotice("The connection was not saved. Connect again to retry.");
      return;
    }
    if (["partial", "unavailable"].includes(pending.importResult)) {
      setLinkedAccountsNotice("Discord is linked. The optional profile import was incomplete or unavailable. You can retry Import profile; your sign-in link is saved.");
      toast("Discord linked; profile import needs attention.", {id:"discord-import-status"});
      return;
    }
    const copy = describeConnectSuccess(pending.provider, pending.already);
    setLinkedAccountsNotice(copy.message);
    if (pending.already) toast(copy.title, { id: "connect-already" });
    else { toast.success(copy.title, { id: "connect-success" }); setJustConnected(pending.provider); }
    if (typeof refreshUser === "function") void refreshUser({ clearOnError: false, source: "settings" });
  }, [linkedAccounts, linkedAccountsLoaded, linkedAccountsError, loadingLinkedAccounts, refreshUser]);

  // Account linking comes back here as a redirect. Every outcome the backend
  // can produce gets a sentence — before this, only two `*_link_failed` codes
  // were mapped and everything else (including the flow succeeding on a second
  // press, and the provider account belonging to someone else) landed silently.
  useEffect(() => {
    if (!user?.id) return;
    const params = new URLSearchParams(location.search);
    const connected = String(params.get("connected") || "").trim().toLowerCase();
    const error = String(params.get("error") || "").trim().toLowerCase();
    const already = String(params.get("already") || "").trim() === "1";
    const provider = String(params.get("provider") || "").trim().toLowerCase();

    if (!connected && !error) return;

    if (connected === "google" || connected === "discord" || connected === "apple") {
      pendingConnectionRef.current = { provider: connected, already, userId: user.id, importResult: params.get("import_result") };
      setLinkedAccountsNotice("Checking the completed connection…");
      void loadConnectedAccounts();
    }

    if (error) {
      const copy = describeOAuthError(error, provider);
      if (copy) {
        setLinkedAccountsNotice(copy.message);
        if (copy.variant === "is-error") {
          toast.error(copy.title, { id: `connect-${copy.code}` });
        } else {
          toast(copy.title, { id: `connect-${copy.code}` });
        }
      }
      // Re-read the real state either way: a failed link tells us nothing about
      // what IS connected, and a stale panel is its own kind of wrong answer.
      void loadConnectedAccounts();
    }

    params.delete("connected");
    params.delete("import_result");
    params.delete("error");
    params.delete("already");
    params.delete("provider");
    params.delete("trace");
    params.delete("oauth_debug");
    params.delete("intent");
    const nextSearch = params.toString();
    navigate(
      {
        pathname: location.pathname,
        search: nextSearch ? `?${nextSearch}` : "",
      },
      { replace: true }
    );
  }, [user?.id, location.pathname, location.search, navigate, refreshUser, loadConnectedAccounts]);

  const startProviderLink = useCallback(async (provider, importProfile = false) => {
    const cleanProvider = String(provider || "").trim().toLowerCase();
    if (!cleanProvider) return;
    setConnectingProvider(cleanProvider);

    // A bundled app cannot do what the web does here. `window.location.href`
    // would navigate the WebView off the bundled document to the API origin,
    // and the redirect back has nowhere to land. The system-browser handoff
    // runs instead: same server decision, same sentences, different transport.
    // Release 2.2.18 (owner item 7): the Discord profile import is asked for
    // here as on the web (`profile_import=1`), so the app can fill the profile
    // connector too. The handoff carries it once platform/mobileOAuth.js sends
    // it with the attempt; until then this argument is ignored and the sign-in
    // link alone is made, as before.
    if (isNativeTrial()) {
      try {
        await startMobileOAuth(cleanProvider, "link", undefined, { profileImport: importProfile === true && cleanProvider === "discord" });
      } catch (error) {
        setConnectingProvider("");
        // Release 2.2.15: the web's sentence, in place; Cancel on iOS says nothing.
        if (!isMobileOAuthCancel(error)) setLinkedAccountsNotice(describeOAuthError(error?.oauthCode || "connect_failed", cleanProvider).message);
      }
      return;
    }

    window.location.href = buildBackendUrl(`/rora/main/auth/connect/${cleanProvider}/start${importProfile === true && cleanProvider === "discord" ? "?profile_import=1" : ""}`);
  }, []);

  // The native link returns through the platform bridge rather than as a
  // redirect, so the outcome arrives as an event. Every result is turned into
  // the SAME sentence the redirect path uses.
  useEffect(() => {
    if (!isNativeTrial()) return undefined;
    const onLinked = (event) => {
      const detail = event.detail || {};
      setConnectingProvider("");
      if (detail.result === "connect_success" || detail.result === "connect_already_mine") {
        const copy = describeConnectSuccess(detail.provider, detail.already === true);
        setLinkedAccountsNotice(copy.message);
        if (detail.already) toast(copy.title, { id: "connect-already" });
        else { toast.success(copy.title, { id: "connect-success" }); setJustConnected(detail.provider); }
        void loadConnectedAccounts();
        if (typeof refreshUser === "function") void refreshUser({ clearOnError: false, source: "settings" });
        return;
      }
      // The redirect flow reports a generic failure as the bucket
      // `connect_error` but puts `connect_failed` in the URL, and the copy is
      // keyed by the latter. Map that one case so both paths say the same
      // thing; every other outcome is already its own key.
      const code = detail.result === "connect_error" ? "connect_failed" : detail.result;
      const copy = describeOAuthError(code, detail.provider);
      setLinkedAccountsNotice(copy.message);
      toast.error(copy.title, { id: "connect-failed" });
    };
    // Release 2.2.15 (owner brief 8): the button resets on EVERY ending, not only a finished link: any error, the
    // browser closed on Android, Cancel on iOS (on 12 Nov a failed Google link left it on "Redirecting...").
    const onSettled = () => setConnectingProvider("");
    window.addEventListener("rora:provider-linked", onLinked);
    window.addEventListener(MOBILE_OAUTH_SETTLED, onSettled);
    return () => {
      window.removeEventListener("rora:provider-linked", onLinked);
      window.removeEventListener(MOBILE_OAUTH_SETTLED, onSettled);
    };
  }, [loadConnectedAccounts, refreshUser]);

  const disconnectProviderLink = useCallback(async (provider, password) => {
    const cleanProvider = String(provider || "").trim().toLowerCase();
    if (!cleanProvider || disconnectingProvider) return { ok: false, message: "Try again in a moment." };

    const userId = linkedUserRef.current;
    linkedRequestRef.current++;
    setDisconnectingProvider(cleanProvider);
    try {
      // This dialog shows the outcome itself, the server's sentence included; a server failure is not an outage
      // notice (release 2.2.15, owner brief 9: connectedAccountsOutcome.js).
      const res = await axios.post(
        `/rora/main/auth/connect/${cleanProvider}/disconnect`,
        { password },
        { roraConnectedAccountOutcome: true },
      );
      if (userId !== linkedUserRef.current) return { ok: false, message: "Account changed. Check the current connection." };
      linkedRequestRef.current++;
      setLinkedAccounts(current => ({ ...current, [cleanProvider]: { connected: false, connectedAt: null, email: null } }));
      const message = res?.data?.message || "Account disconnected.";
      setLinkedAccountsNotice(message);
      toast.success(message);
      await loadConnectedAccounts();
      if (typeof refreshUser === "function") {
        void refreshUser({ clearOnError: false, source: "settings" });
      }
      return { ok: true };
    } catch (err) {
      // Surfaced inline rather than as a toast: the useful cases here are
      // "wrong password" and "you never had one", and both need to be read
      // right next to the field.
      return {
        ok: false,
        message: String(
          err?.response?.data?.message
          || err?.response?.data?.error
          || "Couldn't disconnect that account. Try again.",
        ),
      };
    } finally {
      setDisconnectingProvider("");
    }
  }, [disconnectingProvider, loadConnectedAccounts, refreshUser]);

  const refreshConnectedAccounts = useCallback(async () => {
    if (refreshingLinkedAccounts || loadingLinkedAccounts) return;
    setRefreshingLinkedAccounts(true);
    try {
      if (typeof refreshUser === "function") {
        await refreshUser({ clearOnError: false, source: "settings" });
      }
      const ok = await loadConnectedAccounts();
      if (ok) {
        toast.success("Connected account status refreshed.");
      } else {
        toast.error("Failed to refresh connected account status.");
      }
    } catch {
      toast.error("Failed to refresh session.");
    } finally {
      setRefreshingLinkedAccounts(false);
    }
  }, [refreshUser, refreshingLinkedAccounts, loadingLinkedAccounts, loadConnectedAccounts]);

  const enforcementSummary = useMemo(() => {
    const allSections = getSectionDefinitions();
    let renderedFields = 0;
    let enforcedFields = 0;
    let hiddenStoredOnly = 0;

    for (const section of allSections) {
      for (const field of section.fields) {
        const visible = shouldRenderField(field);
        if (visible) {
          renderedFields += 1;
          if (field.enforced) enforcedFields += 1;
          continue;
        }
        if (field.comingSoon) hiddenStoredOnly += 1;
      }
    }

    return {
      renderedFields,
      enforcedFields,
      hiddenStoredOnly,
    };
  }, []);

  const errorByKeyPath = useMemo(() => {
    const map = new Map();
    for (const entry of errors) {
      if (!entry?.keyPath || map.has(entry.keyPath)) continue;
      map.set(entry.keyPath, entry.message);
    }
    return map;
  }, [errors]);

  const settingsVersion = meta.version || draftSettings?.settings_version || null;

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      // Release 2.2.19n (owner, 20 Nov: N15): with another account on this device, Log out switches to it (Auth opens
      // it at /app, as a switch does); with none, it is the Log in page.
      const outcome = await logout({ switchToNext: true });
      if (outcome?.switched) return;
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
      // The session is still open, so say that plainly instead of leaving the
      // user unsure whether they are signed out.
      toast.error("We couldn't sign you out. Check your connection and try again.");
      setLoggingOut(false);
    }
  }, [loggingOut, logout, navigate]);

  const handleAccountSnapshotRefresh = useCallback(async () => {
    if (typeof refreshUser === "function") {
      await refreshUser({ clearOnError: false, source: "settings" });
    }
    await reload();
  }, [refreshUser, reload]);

  const handleSaveChanges = useCallback(async () => {
    const accountWasDirty = dirtySections.has("account");
    const saved = await saveChanges();
    if (!saved || !accountWasDirty) return;
    await handleAccountSnapshotRefresh();
  }, [dirtySections, saveChanges, handleAccountSnapshotRefresh]);

  const renderFieldControl = useCallback((section, field, value) => {
    const restriction = settingRestriction(meta, `${section.key}.${field.key}`);
    const disabled = saving || restriction.allowed?.length === 0;

    if (field.control === "toggle") {
      return (
        <SettingsToggle
          checked={Boolean(value)}
          disabled={disabled || field.readOnly || !restriction.permits(!value)}
          ariaLabel={field.label}
          onChange={(next) => setFieldValue(section.key, field.key, next)}
        />
      );
    }

    if (field.control === "emailDigest") {
      return (
        <SettingsEmailDigest
          value={value}
          disabled={disabled || field.readOnly}
          onChange={(next) => setFieldValue(section.key, field.key, next)}
        />
      );
    }

    if (field.control === "push") {
      return (
        <SettingsPush
          value={value}
          disabled={disabled || field.readOnly}
          onChange={(next) => setFieldValue(section.key, field.key, next)}
        />
      );
    }

    if (field.control === "select") {
      return (
        <SettingsSelect
          value={value ?? ""}
          disabled={disabled || field.readOnly}
          ariaLabel={field.label}
          options={(field.options || []).map((option) => ({ ...option, disabled: !restriction.permits(option.value) }))}
          onChange={(next) => setFieldValue(section.key, field.key, next)}
        />
      );
    }

    // A verse setting stores two coordinates — versetype keys for predefined
    // verses, verse ids for self-verses. One control writes both.
    if (field.control === "verseRef" || field.control === "verseRefList") {
      const multiple = field.control === "verseRefList";
      const tokens = composeVerseTokens(
        {
          keys: multiple ? value : (value ? [value] : []),
          ids: (() => {
            const companion = draftSettings?.[section.key]?.[field.idCompanion];
            if (multiple) return Array.isArray(companion) ? companion : [];
            return companion ? [companion] : [];
          })(),
        },
        verseOptions,
      );

      return (
        <SettingsVerseInstanceSelect
          values={multiple ? tokens : (tokens[0] || "")}
          options={verseOptions}
          multiple={multiple}
          emptyLabel="No default verse"
          ariaLabel={field.label}
          disabled={disabled || field.readOnly}
          onChange={(next) => setVerseSelection(section.key, field.key, next)}
        />
      );
    }

    if (field.control === "chips") {
      return (
        <SettingsChipsInput
          values={Array.isArray(value) ? value : []}
          disabled={disabled || field.readOnly}
          placeholder="Type verse key, press Enter"
          onChange={(next) => setFieldValue(section.key, field.key, next)}
        />
      );
    }

    if (field.control === "username") {
      return (
        <SettingsUsernameInput
          value={value ?? ""}
          disabled={disabled}
          onUpdated={handleAccountSnapshotRefresh}
        />
      );
    }

    if (field.control === "email") {
      return (
        <SettingsEmailInput
          value={value ?? ""}
          disabled={disabled}
          onUpdated={handleAccountSnapshotRefresh}
        />
      );
    }


    if (field.control === "userAllowlist") {
      return (
        <SettingsUserAllowlist
          values={Array.isArray(value) ? value : []}
          disabled={disabled || field.readOnly}
          currentUserId={user?.id}
          maxItems={field.maxItems || 50}
          onChange={(next) => setFieldValue(section.key, field.key, next)}
        />
      );
    }

    return (
      <SettingsTextInput
        value={value ?? ""}
        ariaLabel={field.label}
        disabled={disabled}
        readOnly={field.readOnly}
        onChange={(next) => setFieldValue(section.key, field.key, next)}
      />
    );
  }, [saving, meta, setFieldValue, verseOptions, draftSettings, setVerseSelection, handleAccountSnapshotRefresh, user?.id]);

  useEffect(() => {
    setBackerAdsDisabled(Boolean(user?.backerAdsDisabled));
  }, [user?.backerAdsDisabled]);

  const handleToggleBackerAds = useCallback(async (nextValue) => {
    if (backerAdsSaving) return;
    const next = Boolean(nextValue);
    setBackerAdsSaving(true);
    setBackerAdsDisabled(next);
    try {
      await axios.post("/rora/main/ads/preference", { backerAdsDisabled: next });
      if (typeof refreshUser === "function") {
        await refreshUser({ clearOnError: false, source: "settings-ads" });
      }
      toast.success(next ? "Ads hidden for your account." : "Ads re-enabled.");
    } catch (err) {
      setBackerAdsDisabled(!next);
      const msg = err?.response?.data?.message || "Failed to update ad preference.";
      toast.error(msg);
    } finally {
      setBackerAdsSaving(false);
    }
  }, [backerAdsSaving, refreshUser]);

  const handleRedeemBackerCode = useCallback(async () => {
    const code = backerCode.trim();
    if (!code) return;
    setBackerRedeemStatus("loading");
    setBackerRedeemMessage("");
    try {
      await axios.post("/rora/main/cockpit/backer-badge/redeem", { backerCode: code });
      setBackerRedeemStatus("success");
      setBackerRedeemMessage("Backer badge claimed successfully!");
      setBackerCode("");
      toast.success("Backer badge claimed!");
      if (typeof refreshUser === "function") {
        await refreshUser({ clearOnError: false, source: "settings" });
      }
    } catch (err) {
      setBackerRedeemStatus("error");
      const msg = err?.response?.data?.error || "Failed to redeem backer code.";
      setBackerRedeemMessage(msg);
    }
  }, [backerCode, refreshUser]);

  const handleBackToPrevious = useCallback(() => {
    if (isPhone && phoneSectionKey) {
      setPhoneSectionKey("");
      return;
    }

    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    const fallbackPath = String(location.state?.settingsReturnTo || "").trim();
    if (fallbackPath) {
      navigate(fallbackPath, { replace: true });
      return;
    }

    navigate("/app", { replace: true });
  }, [isPhone, location.state?.settingsReturnTo, navigate, phoneSectionKey]);

  // On a phone a swipe right does what the back button does: from a section
  // back to the settings list, and from the list to the page before Settings.
  const settingsPageElement = useCallback(() => (
    contentScrollerRef.current?.closest(".main-settings-shell") || null
  ), []);
  // An open section closes onto the list: the same page, with new content.
  // The header button slides the page away as a finished swipe does (only on
  // a phone; elsewhere it just goes back).
  const goBackInSettings = useSwipeBack({ enabled: isPhone, element: settingsPageElement, onBack: handleBackToPrevious, stays: () => Boolean(phoneSectionKey) });
  // Android's system Back agrees with the swipe and the header button: an open
  // section closes to the settings list first. Without this, Back from a
  // section left Settings altogether (8B integration test). A no-op on the web
  // and on iOS, which have no hardware back (useDismissLayer).
  useDismissLayer(isPhone && Boolean(phoneSectionKey), goBackInSettings);

  const phoneSectionTitle = useMemo(() => (
    railSections.find((section) => section.key === phoneSectionKey)?.label || "Settings"
  ), [phoneSectionKey, railSections]);

  const shouldRenderSection = useCallback((sectionKey) => (
    !isPhone || phoneSectionKey === sectionKey
  ), [isPhone, phoneSectionKey]);

  const header = (
    <div className="main-settings-head">
      <div className="main-settings-head-left">
        <button
          type="button"
          className="main-circle-btn main-settings-back-btn"
          aria-label={isPhone && phoneSectionKey ? "Back to settings" : "Back to Main"}
          onClick={goBackInSettings}
        >
          <ArrowLeft size={18} />
        </button>

        <div>
          <h1 className="main-settings-page-title">{isPhone && phoneSectionKey ? phoneSectionTitle : "Settings"}</h1>
          <p className="main-settings-page-subtitle">
            Main account controls aligned with the current validation schema.
          </p>
        </div>
      </div>

      <div className="main-settings-head-status">
        <p>Last update: {formatTime(lastSavedAt)}</p>
      </div>

      {/* Signing out used to live only at the bottom of "Sessions & Password".
          On a phone that is three taps and a section name that never says
          "log out", so the action rides the header at every width instead. */}
      <button
        type="button"
        className="main-settings-head-logout"
        onClick={handleLogout}
        disabled={loggingOut}
      >
        <LogOut size={15} aria-hidden="true" />
        <span>{loggingOut ? "Signing out…" : "Log out"}</span>
      </button>
    </div>
  );

  const statusCard = (
    <div className="main-settings-status-card">
      <h3>Status</h3>
      <p>
        <span>Schema version</span>
        <strong>{settingsVersion || "n/a"}</strong>
      </p>
      <p>
        <span>Rendered controls</span>
        <strong>{enforcementSummary.renderedFields}</strong>
      </p>
      <p>
        <span>Enforced controls</span>
        <strong>{enforcementSummary.enforcedFields}</strong>
      </p>
      <p>
        <span>Stored-only hidden</span>
        <strong>{enforcementSummary.hiddenStoredOnly}</strong>
      </p>
      <small>
        Policy: {STORED_ONLY_POLICY === "hide" ? "stored-only settings are hidden" : "stored-only settings are visible"}.
      </small>
    </div>
  );

  const content = (
    <>
      {loading ? (
        <div className="main-settings-state-card">
          <LoadingState />
        </div>
      ) : loadError ? (
        <div className="main-settings-state-card is-error">
          <p>{loadError}</p>
          <button type="button" className="main-settings-retry-btn" onClick={() => reload()}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <SettingsErrorBanner errors={errors} />
          <SettingsPolicyNotice meta={meta} hasDirty={hasDirty} saving={saving} onReload={reload} />

          {renderableSections.map((section) => (
            <Fragment key={section.key}>
            {shouldRenderSection(section.key) ? (
            <SettingsSectionCard
              id={`settings-${section.key}`}
              sectionKey={section.key}
              title={section.label}
              description={section.description}
              innerRef={(node) => registerSectionRef(section.key, node)}
            >
              {section.fields.map((field) => {
                if (field.visibleWhen) {
                  const controllingValue = draftSettings?.[section.key]?.[field.visibleWhen.key];
                  if (controllingValue !== field.visibleWhen.equals) return null;
                }
                const keyPath = `${section.key}.${field.key}`;
                const value = draftSettings?.[section.key]?.[field.key];
                const fieldError = errorByKeyPath.get(keyPath) || "";
                const badges = buildBadges(field);

                let helper = field.helperText || "";
                if (field.joinedOnly && verseOptions.length === 0) {
                  helper = "Join a verse to configure this.";
                }
                if (field.key === "recommendVerses" && value === false) {
                  helper = "Recommendations will be hidden in Verse Hub.";
                }

                return (
                  <SettingsRow
                    key={keyPath}
                    label={field.label}
                    description={field.description}
                    helper={[helper, settingRestriction(meta, keyPath).message].filter(Boolean).join(" ")}
                    badges={badges}
                    error={fieldError}
                  >
                    {renderFieldControl(section, field, value)}
                  </SettingsRow>
                );
              })}
              {section.key === "account" ? (
                <SettingsRow
                  label="Birthday"
                  description="Your birthday is private and cannot be edited in Settings. Contact support to correct a mistake."
                >
                  <InfoLink className="main-settings-connected-btn main-settings-birthday-link" to="/contact#privacy-requests">
                    Request a birthday correction
                  </InfoLink>
                </SettingsRow>
              ) : null}
            </SettingsSectionCard>
            ) : null}
            {section.key === "privacy" && shouldRenderSection(BLOCKED_USERS_SECTION.key) ? (
              <SettingsBlockedUsers
                sectionKey={BLOCKED_USERS_SECTION.key}
                title={BLOCKED_USERS_SECTION.label}
                innerRef={(node) => registerSectionRef(BLOCKED_USERS_SECTION.key, node)}
              />
            ) : null}
            </Fragment>
          ))}

          {shouldRenderSection(BACKER_BADGE_SECTION.key) ? (
            <SettingsSectionCard
              id="settings-backer-badge"
              sectionKey={BACKER_BADGE_SECTION.key}
              title="Backer Badge"
              description={user?.isBacker
                ? "Your account has the early backer badge."
                : "Redeem a backer code to claim the early supporter badge."}
              innerRef={(node) => registerSectionRef(BACKER_BADGE_SECTION.key, node)}
            >
              {user?.isBacker ? (
                <SettingsRow
                  label="Status"
                  description="Your backer badge is active and displayed across your profiles."
                >
                  <span className="main-settings-connected-status is-on">Active</span>
                </SettingsRow>
              ) : (
                <SettingsRow
                  label="Claim Code"
                  description="Enter your unique backer code from your Kickstarter reward."
                  error={backerRedeemStatus === "error" ? backerRedeemMessage : ""}
                  helper={backerRedeemStatus === "success" ? backerRedeemMessage : ""}
                >
                  <div className="main-settings-connected-control">
                    <input
                      type="text"
                      className="main-settings-text-input"
                      placeholder="Enter backer code"
                      aria-label="Backer code"
                      value={backerCode}
                      disabled={backerRedeemStatus === "loading"}
                      onChange={(e) => {
                        setBackerCode(e.target.value);
                        if (backerRedeemStatus) {
                          setBackerRedeemStatus("");
                          setBackerRedeemMessage("");
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleRedeemBackerCode();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="main-settings-connected-btn"
                      disabled={!backerCode.trim() || backerRedeemStatus === "loading"}
                      onClick={handleRedeemBackerCode}
                    >
                      {backerRedeemStatus === "loading" ? "Claiming..." : "Claim"}
                    </button>
                  </div>
                </SettingsRow>
              )}
            </SettingsSectionCard>
          ) : null}

          {user?.isBacker && shouldRenderSection(BACKER_PRIVILEGES_SECTION.key) ? (
            <SettingsSectionCard
              id="settings-backer-privileges"
              sectionKey={BACKER_PRIVILEGES_SECTION.key}
              title="Backer Privileges"
              description="Perks reserved for early Kickstarter backers. These privileges stay with your account permanently."
              eyebrow="Founding Backer"
              variant="premium"
              innerRef={(node) => registerSectionRef(BACKER_PRIVILEGES_SECTION.key, node)}
            >
              <SettingsRow
                label="Hide ads"
                description="Turn off all ad surfaces across Rora. Available only to verified Kickstarter backers."
                helper={backerAdsDisabled ? "Ad surfaces are suppressed account-wide." : "Ad surfaces render normally."}
              >
                <label className="main-settings-connected-control">
                  <input
                    type="checkbox"
                    checked={backerAdsDisabled}
                    disabled={backerAdsSaving}
                    onChange={(event) => handleToggleBackerAds(event.target.checked)}
                  />
                  <span>{backerAdsDisabled ? "Ads hidden" : "Ads enabled"}</span>
                </label>
              </SettingsRow>
            </SettingsSectionCard>
          ) : null}

          {shouldRenderSection("parentLink") ? (
            <SettingsParentLink key={user?.id} accountId={user?.id}
              innerRef={(node) => registerSectionRef("parentLink", node)} />
          ) : null}

          {shouldRenderSection(SUPPORT_SECTION.key) ? (
            <SettingsSupportSection
              innerRef={(node) => registerSectionRef(SUPPORT_SECTION.key, node)}
            />
          ) : null}

          {shouldRenderSection(LEGAL_SECTION.key) ? (
            <SettingsSectionCard
              id="settings-legal"
              sectionKey={LEGAL_SECTION.key}
              title="Legal"
              description="Review our latest policy documents."
              innerRef={(node) => registerSectionRef(LEGAL_SECTION.key, node)}
            >
              <p className="main-settings-connected-note">
                Review a policy and return here to continue editing your settings.
              </p>

              <SettingsRow
                label="Terms of Service"
                description="Service rules, account responsibilities, and usage terms."
              >
                <InfoLink className="main-settings-connected-btn main-settings-legal-link" to="/terms">
                  <ExternalLink size={14} />
                  <span>Open Terms</span>
                </InfoLink>
              </SettingsRow>

              <SettingsRow
                label="Privacy Policy"
                description="How account data is collected, used, and safeguarded."
              >
                <InfoLink className="main-settings-connected-btn main-settings-legal-link" to="/privacy">
                  <ExternalLink size={14} />
                  <span>Open Privacy</span>
                </InfoLink>
              </SettingsRow>
            </SettingsSectionCard>
          ) : null}

          {shouldRenderSection(CONNECTED_ACCOUNTS_SECTION.key) ? (
            <SettingsSectionCard
              id="settings-connected-accounts"
              sectionKey={CONNECTED_ACCOUNTS_SECTION.key}
              title="Connected Accounts"
              description={AUTH_PROVIDER_FLAGS.google
                ? "Link Google or Discord for one-click account access."
                : "Link Discord for one-click account access."}
              innerRef={(node) => registerSectionRef(CONNECTED_ACCOUNTS_SECTION.key, node)}
            >
              <p className="main-settings-connected-note">{linkedAccountsNotice}</p>

              {/* Asked at connect time, once, on a genuinely new link. This is
                  the moment the person is thinking about this connection — a
                  privacy control they have to go hunting for later is one they
                  will never find. */}
              {justConnected ? (
                <div className="main-settings-connect-prompt">
                  <p className="main-settings-connect-prompt-title">
                    {justConnected === "google" ? "Google" : "Discord"} connected — who should see it?
                  </p>
                  <p className="main-settings-connect-prompt-body">
                    Your account link is saved. Optional profile imports start private. Choose a wider audience only if you want to share those details. You can change this any time.
                  </p>
                  <div className="main-settings-connect-prompt-actions">
                    <button
                      type="button"
                      className="main-settings-connect-prompt-primary"
                      onClick={() => setLinkedAccountsVisibility("public")}
                      disabled={visibilitySaving}
                    >
                      Show on my profile
                    </button>
                    <button
                      type="button"
                      className="main-settings-connect-prompt-secondary"
                      onClick={() => setLinkedAccountsVisibility("friends")}
                      disabled={visibilitySaving}
                    >
                      Friends only
                    </button>
                    <button
                      type="button"
                      className="main-settings-connect-prompt-secondary"
                      onClick={() => setLinkedAccountsVisibility("self")}
                      disabled={visibilitySaving}
                    >
                      Keep it private
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Release 2.2.18a (owner, 14 Nov: "a setting change for private or public to display the connected
                  discord account, simply"): one switch, private (the default) or public, for the connected Discord
                  (its status, name, picture and verified accounts) on your profile. */}
              <SettingsRow
                label="Show my connected Discord on my profile"
                description={
                  linkedAccountsVisibility === "public"
                    ? "Public: anyone viewing your profile sees your connected Discord, its name, picture and verified accounts."
                    : linkedAccountsVisibility === "friends"
                      ? "Friends only: your friends see your connected Discord on your profile."
                      : "Private: only you see your connected Discord. Turn this on to show it on your profile."
                }
              >
                <div className="main-settings-provider-cell">
                  <SettingsToggle
                    ariaLabel="Show my connected Discord on my profile"
                    checked={linkedAccountsVisibility !== "self"}
                    disabled={visibilitySaving}
                    onChange={(next) => setLinkedAccountsVisibility(next ? "public" : "self")}
                  />
                  {/* The toggle covers the two ends. "Friends" is a real stored
                      value, so name it rather than letting the toggle imply
                      it's simply "on". */}
                  {linkedAccountsVisibility === "friends" ? (
                    <p className="main-settings-connected-meta"><span>Currently: friends only</span></p>
                  ) : null}
                </div>
              </SettingsRow>

              {AUTH_PROVIDER_FLAGS.google ? (
                <SettingsProviderRow
                  provider="google"
                  label="Google"
                  description="Use your Google account to sign in."
                  loading={loadingLinkedAccounts && !linkedAccountsLoaded}
                  statusError={linkedAccountsError}
                  known={linkedAccountsLoaded}
                  connected={linkedAccounts.google.connected}
                  connectedAt={linkedAccounts.google.connectedAt}
                  email={linkedAccounts.google.email}
                  connecting={connectingProvider === "google"}
                  disconnecting={disconnectingProvider === "google"}
                  disabled={refreshingLinkedAccounts || loadingLinkedAccounts || !linkedAccountsLoaded}
                  onConnect={startProviderLink}
                  onDisconnect={disconnectProviderLink}
                />
              ) : null}

              <SettingsProviderRow
                provider="discord"
                label="Discord"
                description="Use your Discord account to sign in."
                loading={loadingLinkedAccounts && !linkedAccountsLoaded}
                statusError={linkedAccountsError}
                known={linkedAccountsLoaded}
                accountId={linkedAccounts.discord.accountId}
                connected={linkedAccounts.discord.connected}
                connectedAt={linkedAccounts.discord.connectedAt}
                email={linkedAccounts.discord.email}
                connecting={connectingProvider === "discord"}
                disconnecting={disconnectingProvider === "discord"}
                disabled={refreshingLinkedAccounts || loadingLinkedAccounts || !linkedAccountsLoaded}
                onConnect={startProviderLink}
                onDisconnect={disconnectProviderLink}
              />

              {linkedAccounts.apple.available && isAuthProviderEnabled("apple") ? (
                <SettingsProviderRow
                  provider="apple"
                  label="Apple"
                  description="Use your Apple ID to sign in. Apple may give Rora a private relay address instead of your own."
                  loading={loadingLinkedAccounts && !linkedAccountsLoaded}
                  statusError={linkedAccountsError}
                  known={linkedAccountsLoaded}
                  connected={linkedAccounts.apple.connected}
                  connectedAt={linkedAccounts.apple.connectedAt}
                  email={linkedAccounts.apple.email}
                  connecting={connectingProvider === "apple"}
                  disconnecting={disconnectingProvider === "apple"}
                  disabled={refreshingLinkedAccounts || loadingLinkedAccounts || !linkedAccountsLoaded}
                  onConnect={startProviderLink}
                  onDisconnect={disconnectProviderLink}
                />
              ) : null}

              {linkedAccounts.discord.connected ? (
                <SettingsRow label="Import Discord profile" description="Optional: import your Discord display name, avatar and supported verified account names. Discord will ask for connection access. The import starts private; use Linked Accounts to share it.">
                  <button type="button" className="main-settings-connected-refresh" disabled={!!connectingProvider || !!disconnectingProvider} onClick={() => startProviderLink("discord", true)}>Import profile</button>
                </SettingsRow>
              ) : null}
              <p className="main-settings-connected-note">Removing the Rora link removes its stored Discord profile. To remove remote authorization, open Discord User Settings → Authorized Apps and deauthorize Rora.</p>
              <SettingsRow
                label="Refresh status"
                description="Checks whether your account is currently linked."
              >
                <button
                  type="button"
                  className="main-settings-connected-refresh"
                  onClick={refreshConnectedAccounts}
                  disabled={refreshingLinkedAccounts || loadingLinkedAccounts || !!connectingProvider}
                >
                  <RefreshCcw size={14} />
                  <span>{refreshingLinkedAccounts || loadingLinkedAccounts ? "Refreshing..." : "Refresh"}</span>
                </button>
              </SettingsRow>
            </SettingsSectionCard>
          ) : null}

          {shouldRenderSection(SESSION_SECTION.key) ? (
            <SettingsSessionSection
              sectionKey={SESSION_SECTION.key}
              innerRef={(node) => registerSectionRef(SESSION_SECTION.key, node)}
              disabled={saving || loggingOut}
              onLogout={handleLogout}
              twoFactorEnabled={draftSettings?.account?.twoFactorEnabled === true}
              onTwoFactorChanged={() => { void reload(); }}
            />
          ) : null}

          {shouldRenderSection(DANGER_SECTION.key) ? (
            <SettingsDangerZone
              sectionKey={DANGER_SECTION.key}
              innerRef={(node) => registerSectionRef(DANGER_SECTION.key, node)}
            />
          ) : null}
        </>
      )}
    </>
  );

  const phoneSettingsDetailOpen = isPhone && !!phoneSectionKey;

  return (
    <SettingsLayout
      rootClassName={isPhone ? `is-phone-settings${phoneSettingsDetailOpen ? " is-phone-settings-detail" : ""}` : ""}
      contentScrollerRef={contentScrollerRef}
      header={header}
      rail={phoneSettingsDetailOpen ? null : (
        <SettingsRail
          sections={railSections}
          activeSection={isPhone ? "" : activeSection}
          onSelect={selectSettingsSection}
        />
      )}
      status={statusCard}
      footer={(
        <SettingsFooterBar
          visible={hasDirty}
          saving={saving}
          dirtyCount={dirtySections.size}
          onDiscard={discardChanges}
          onSave={() => {
            void handleSaveChanges();
          }}
        />
      )}
    >
      {content}
    </SettingsLayout>
  );
}
