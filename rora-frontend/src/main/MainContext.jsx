import { recoveryOwner } from "../platform/browserRecovery.js";
import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { MAIN_HOME_PATH } from "./utils/mainHome.js";
import useMainPageHistory from './mobile/useMainPageHistory.js';

export const MainContext = createContext(null);

const MAIN_SECTION_KEYS = new Set(["feed", "messages", "verses", "overview"]);

function logMainContextInfo(...args) {
  if (import.meta.env.DEV) {
    console.info(...args);
  }
}

function normalizeUsername(value = "") {
  return String(value || "").replace(/^@/, "").trim();
}

function resolveSectionFromPath(pathname = "") {
  const normalizedPath = String(pathname || "").trim();
  if (/^\/profile\/[^/]+/i.test(normalizedPath)) return "profile";
  const match = normalizedPath.match(/^\/main\/([^/?#]+)/i);
  const section = String(match?.[1] || "").trim().toLowerCase();
  return MAIN_SECTION_KEYS.has(section) ? section : "verses";
}

export default function MainProvider({ children, forcedActiveSection = "" }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnToPreviousMainPage = useMainPageHistory(user);
  const derivedSection = useMemo(() => resolveSectionFromPath(location.pathname), [location.pathname]);
  const resolvedForcedSection = String(forcedActiveSection || "").trim().toLowerCase();
  const effectiveSection = resolvedForcedSection || derivedSection;

  const [activeSection, setActiveSectionRaw] = useState(() => effectiveSection);
  const setActiveSection = useCallback((section) => {
    setActiveSectionRaw(String(section || "").trim().toLowerCase() || "feed");
  }, []);
  const [composerOpen, setComposerOpen] = useState(false);
  const [verseSettingsOpen, setVerseSettingsOpen] = useState(false);
  const [profileTargetUserId, setProfileTargetUserId] = useState(null);
  const [profileReturn, setProfileReturn] = useState(() => location.state?.mainProfileReturn || null);
  const [profileShellBackground, setProfileShellBackground] = useState(null);
  const [verseShellBackground, setVerseShellBackground] = useState(null);
  const [verseHubIntent, setVerseHubIntent] = useState(null);
  const [verseBrowseMode, setVerseBrowseMode] = useState(false);
  const [verseBrowseSearch, setVerseBrowseSearch] = useState("");
  const [verseSearchScope, setVerseSearchScope] = useState("joined");
  // The phone top bar's label while the Verse hub is showing ("Joined",
  // "VerseLibrary", "Owned 3"); null falls back to the section's own suffix.
  const [verseTopbarLabel, setVerseTopbarLabel] = useState(null);
  const [inboxFocusIntent, setInboxFocusIntent] = useState(null);

  useEffect(() => {
    setActiveSectionRaw((prev) => (prev === effectiveSection ? prev : effectiveSection));
  }, [effectiveSection]);

  useEffect(() => {
    if (effectiveSection !== "verses") return;
    if (location.state?.openVerseLibrary === true) {
      setVerseBrowseMode(true);
    } else if (location.state?.openVerseHub === true) {
      setVerseBrowseMode(false);
      setVerseBrowseSearch("");
    }
  }, [effectiveSection, location.state?.openVerseHub, location.state?.openVerseLibrary]);

  useEffect(() => {
    if (user?.id && !Number.isFinite(Number(profileTargetUserId))) {
      setProfileTargetUserId(Number(user.id));
    }
  }, [user?.id, profileTargetUserId]);

  const rememberProfileReturn = useCallback((override = null) => {
    if (effectiveSection === "profile") return null;
    if (override?.path) {
      const next = {
        historyIndex: override.historyIndex,
        section: override.section || effectiveSection,
        path: String(override.path),
        state: override.state || null,
        at: Date.now(),
      };
      setProfileReturn(next);
      return next;
    }
    const next = {
      section: effectiveSection,
      path: `${location.pathname || ""}${location.search || ""}${location.hash || ""}`,
      state: location.state || null,
      at: Date.now(),
    };
    setProfileReturn(next);
    return next;
  }, [effectiveSection, location.hash, location.pathname, location.search, location.state]);

  // `options.returnTo`: where Rora's own back from the profile goes, as for
  // openProfileForUser (a conversation passes its return snapshot).
  const openProfileByUsername = useCallback((rawUsername, options = {}) => {
    const username = normalizeUsername(rawUsername);
    if (!username) return false;

    const returnTarget = rememberProfileReturn(options?.returnTo || null) || profileReturn;

    const ownUsername = normalizeUsername(user?.username || "");
    if (ownUsername && ownUsername.toLowerCase() === username.toLowerCase() && Number.isFinite(Number(user?.id))) {
      setProfileTargetUserId(Number(user.id));
    }

    navigate(`/profile/${encodeURIComponent(username)}`, {
      state: returnTarget ? { mainProfileReturn: returnTarget } : undefined,
    });
    return true;
  }, [navigate, profileReturn, rememberProfileReturn, user?.id, user?.username]);

  const openProfileForUser = useCallback(async (userId, options = {}) => {
    const nextUserId = Number(userId);
    if (!Number.isFinite(nextUserId) || nextUserId <= 0) {
      console.error("[MainContext] openProfileForUser received invalid userId", { userId, nextUserId });
      return false;
    }

    logMainContextInfo("[MainContext] openProfileForUser", {
      fromSection: effectiveSection,
      nextUserId,
    });

    const current = recoveryOwner(user?.id);
    try {
      const response = await axios.post("/rora/main/pullUser", { identifier: nextUserId });
      if (!current()) return false;
      const row = response?.data?.fUser || null;
      const username = normalizeUsername(row?.username || "");
      const canOpenProfile = row?.canOpenProfile !== false;

      if (!username || !canOpenProfile) {
        toast.error("This profile is not available.");
        return false;
      }

      const returnTarget = rememberProfileReturn(options?.returnTo || null) || profileReturn;
      setProfileTargetUserId(nextUserId);
      const nextSearch = typeof options?.search === "string" ? options.search.trim() : "";
      const normalizedSearch = nextSearch
        ? (nextSearch.startsWith("?") ? nextSearch : `?${nextSearch}`)
        : "";
      navigate(`/profile/${encodeURIComponent(username)}${normalizedSearch}`, {
        state: returnTarget ? { mainProfileReturn: returnTarget } : undefined,
      });
      return true;
    } catch {
      if (!current()) return false;
      toast.error("Could not open this profile.");
      return false;
    }
  }, [effectiveSection, navigate, profileReturn, rememberProfileReturn, user?.id]);

  const openOwnProfile = useCallback(async () => {
    if (Number.isFinite(Number(user?.id))) {
      setProfileTargetUserId(Number(user.id));
    }
    setProfileReturn(null);

    const username = normalizeUsername(user?.username || "");
    if (username) {
      navigate(`/profile/${encodeURIComponent(username)}`);
      return true;
    }

    if (Number.isFinite(Number(user?.id))) {
      return openProfileForUser(Number(user.id));
    }

    return false;
  }, [navigate, openProfileForUser, user?.id, user?.username]);

  const returnFromProfile = useCallback(() => {
    if (Number.isInteger(profileReturn?.historyIndex) && window.history.state?.idx === profileReturn.historyIndex + 1) {
      navigate(-1);
    } else if (profileReturn?.path) {
      // Restore the captured Rora Main location directly. Browser history may
      // contain preview/profile entries created after the user left that page,
      // so navigate(-1) is not a reliable representation of "where I came
      // from" here.
      navigate(profileReturn.path, {
        replace: true,
        state: profileReturn.state || null,
      });
    } else if (window.history.length > 1) {
      // Direct/shared profile routes have no in-app snapshot. In that case the
      // real browser predecessor is more truthful than forcing the home page.
      navigate(-1);
    } else {
      navigate(MAIN_HOME_PATH);
    }
    if (user?.id) {
      setProfileTargetUserId(Number(user.id));
    }
    setProfileReturn(null);
  }, [navigate, profileReturn, user?.id]);

  const openVerseHubFor = useCallback((verseRef) => {
    const source = verseRef && typeof verseRef === "object"
      ? verseRef
      : { verseKey: verseRef };
    const verseId = Number(source?.verseId ?? source?.verse_id);
    const verseKey = String(source?.verseKey || source?.templateKey || "").trim().toLowerCase();
    const slug = String(source?.slug || source?.verseSlug || "").trim().toLowerCase();
    if ((!Number.isFinite(verseId) || verseId <= 0) && !verseKey && !slug) return;
    setVerseHubIntent({
      verseId: Number.isFinite(verseId) && verseId > 0 ? verseId : null,
      verseKey: verseKey || null,
      slug: slug || null,
      at: Date.now(),
    });
    navigate("/main/verses");
  }, [navigate]);

  const clearVerseHubIntent = useCallback(() => {
    setVerseHubIntent(null);
  }, []);

  const toggleVerseBrowseMode = useCallback(() => {
    setVerseBrowseMode((prev) => !prev);
  }, []);

  const pushInboxFocusIntent = useCallback((intent = {}) => {
    if (!intent || typeof intent !== "object") {
      console.error("[MainContext] pushInboxFocusIntent rejected invalid intent", intent);
      return;
    }
    const nextIntent = {
      ...intent,
      token: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      createdAt: Date.now(),
    };
    logMainContextInfo("[MainContext] pushInboxFocusIntent", nextIntent);
    setInboxFocusIntent(nextIntent);
  }, []);

  const clearInboxFocusIntent = useCallback(() => {
    setInboxFocusIntent(null);
  }, []);

  const value = useMemo(() => ({
    user,
    returnToPreviousMainPage,
    activeSection,
    setActiveSection,
    composerOpen,
    setComposerOpen,
    verseSettingsOpen,
    setVerseSettingsOpen,
    profileTargetUserId,
    setProfileTargetUserId,
    profileReturn,
    profileShellBackground,
    verseShellBackground,
    openProfileForUser,
    openProfileByUsername,
    openOwnProfile,
    returnFromProfile,
    setProfileShellBackground,
    setVerseShellBackground,
    verseHubIntent,
    verseBrowseMode,
    verseBrowseSearch,
    verseSearchScope,
    verseTopbarLabel,
    setVerseBrowseMode,
    setVerseBrowseSearch,
    setVerseSearchScope,
    setVerseTopbarLabel,
    toggleVerseBrowseMode,
    openVerseHubFor,
    clearVerseHubIntent,
    inboxFocusIntent,
    pushInboxFocusIntent,
    clearInboxFocusIntent,
  }), [
    user,
    returnToPreviousMainPage,
    activeSection,
    setActiveSection,
    composerOpen,
    verseSettingsOpen,
    profileTargetUserId,
    profileReturn,
    profileShellBackground,
    verseShellBackground,
    openProfileForUser,
    openProfileByUsername,
    openOwnProfile,
    returnFromProfile,
    setProfileShellBackground,
    setVerseShellBackground,
    verseHubIntent,
    verseBrowseMode,
    verseBrowseSearch,
    verseSearchScope,
    verseTopbarLabel,
    setVerseBrowseMode,
    setVerseBrowseSearch,
    setVerseSearchScope,
    setVerseTopbarLabel,
    toggleVerseBrowseMode,
    openVerseHubFor,
    clearVerseHubIntent,
    inboxFocusIntent,
    pushInboxFocusIntent,
    clearInboxFocusIntent,
  ]);

  return (
    <MainContext.Provider value={value}>
      {children}
    </MainContext.Provider>
  );
}
