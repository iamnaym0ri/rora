import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";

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
  return MAIN_SECTION_KEYS.has(section) ? section : "feed";
}

export default function MainProvider({ children }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const derivedSection = useMemo(() => resolveSectionFromPath(location.pathname), [location.pathname]);

  const [activeSection, setActiveSectionRaw] = useState(() => derivedSection);
  const setActiveSection = useCallback((section) => {
    setActiveSectionRaw(String(section || "").trim().toLowerCase() || "feed");
  }, []);
  const [composerOpen, setComposerOpen] = useState(false);
  const [verseSettingsOpen, setVerseSettingsOpen] = useState(false);
  const [profileTargetUserId, setProfileTargetUserId] = useState(null);
  const [profileReturn, setProfileReturn] = useState(null);
  const [profileShellBackground, setProfileShellBackground] = useState(null);
  const [verseShellBackground, setVerseShellBackground] = useState(null);
  const [verseHubIntent, setVerseHubIntent] = useState(null);
  const [verseBrowseMode, setVerseBrowseMode] = useState(false);
  const [verseBrowseSearch, setVerseBrowseSearch] = useState("");
  const [inboxFocusIntent, setInboxFocusIntent] = useState(null);

  useEffect(() => {
    setActiveSectionRaw((prev) => (prev === derivedSection ? prev : derivedSection));
  }, [derivedSection]);

  useEffect(() => {
    if (user?.id && !Number.isFinite(Number(profileTargetUserId))) {
      setProfileTargetUserId(Number(user.id));
    }
  }, [user?.id, profileTargetUserId]);

  const rememberProfileReturn = useCallback(() => {
    if (derivedSection === "profile") return;
    setProfileReturn({
      section: derivedSection,
      path: location.pathname,
      at: Date.now(),
    });
  }, [derivedSection, location.pathname]);

  const openProfileByUsername = useCallback((rawUsername) => {
    const username = normalizeUsername(rawUsername);
    if (!username) return false;

    rememberProfileReturn();

    const ownUsername = normalizeUsername(user?.username || "");
    if (ownUsername && ownUsername.toLowerCase() === username.toLowerCase() && Number.isFinite(Number(user?.id))) {
      setProfileTargetUserId(Number(user.id));
    }

    navigate(`/profile/${encodeURIComponent(username)}`);
    return true;
  }, [navigate, rememberProfileReturn, user?.id, user?.username]);

  const openProfileForUser = useCallback(async (userId) => {
    const nextUserId = Number(userId);
    if (!Number.isFinite(nextUserId) || nextUserId <= 0) {
      console.error("[MainContext] openProfileForUser received invalid userId", { userId, nextUserId });
      return false;
    }

    logMainContextInfo("[MainContext] openProfileForUser", {
      fromSection: derivedSection,
      nextUserId,
    });

    try {
      const response = await axios.post("/rora/main/pullUser", { identifier: nextUserId });
      const row = response?.data?.fUser || null;
      const username = normalizeUsername(row?.username || "");
      const canOpenProfile = row?.canOpenProfile !== false;

      if (!username || !canOpenProfile) {
        toast.error("This profile is not available.");
        return false;
      }

      rememberProfileReturn();
      setProfileTargetUserId(nextUserId);
      navigate(`/profile/${encodeURIComponent(username)}`);
      return true;
    } catch {
      toast.error("Could not open this profile.");
      return false;
    }
  }, [derivedSection, navigate, rememberProfileReturn]);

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
    if (profileReturn?.path) {
      if (window.history.length > 1) {
        navigate(-1);
      } else {
        navigate(profileReturn.path, { replace: true });
      }
    } else {
      navigate("/main/feed");
    }
    if (user?.id) {
      setProfileTargetUserId(Number(user.id));
    }
    setProfileReturn(null);
  }, [navigate, profileReturn?.path, user?.id]);

  const openVerseHubFor = useCallback((verseKey) => {
    const key = String(verseKey || "").trim().toLowerCase();
    if (!key) return;
    setVerseHubIntent({ verseKey: key, at: Date.now() });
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
    setVerseBrowseMode,
    setVerseBrowseSearch,
    toggleVerseBrowseMode,
    openVerseHubFor,
    clearVerseHubIntent,
    inboxFocusIntent,
    pushInboxFocusIntent,
    clearInboxFocusIntent,
  }), [
    user,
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
    setVerseBrowseMode,
    setVerseBrowseSearch,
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
