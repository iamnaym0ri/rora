import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../useAuth.js";

export const MainContext = createContext(null);

function logMainContextInfo(...args) {
  if (import.meta.env.DEV) {
    console.info(...args);
  }
}

export default function MainProvider({ children }) {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState("feed");
  const [composerOpen, setComposerOpen] = useState(false);
  const [verseSettingsOpen, setVerseSettingsOpen] = useState(false);
  const [profileTargetUserId, setProfileTargetUserId] = useState(null);
  const [profileReturn, setProfileReturn] = useState(null);
  const [profileShellBackground, setProfileShellBackground] = useState(null);
  const [verseShellBackground, setVerseShellBackground] = useState(null);
  const [verseHubIntent, setVerseHubIntent] = useState(null);
  const [verseBrowseMode, setVerseBrowseMode] = useState(false);
  const [inboxFocusIntent, setInboxFocusIntent] = useState(null);

  useEffect(() => {
    if (user?.id && !profileTargetUserId) {
      setProfileTargetUserId(Number(user.id));
    }
  }, [user?.id, profileTargetUserId]);

  const openProfileForUser = useCallback((userId) => {
    const nextUserId = Number(userId);
    if (!Number.isFinite(nextUserId)) {
      console.error("[MainContext] openProfileForUser received invalid userId", { userId, nextUserId });
      return;
    }
    logMainContextInfo("[MainContext] openProfileForUser", {
      fromSection: activeSection,
      nextUserId,
    });
    if (activeSection !== "profile") {
      setProfileReturn({ section: activeSection, at: Date.now() });
    }
    setProfileTargetUserId(nextUserId);
    setActiveSection("profile");
  }, [activeSection]);

  const openOwnProfile = useCallback(() => {
    if (user?.id) {
      setProfileTargetUserId(Number(user.id));
    }
    setProfileReturn(null);
    setActiveSection("profile");
  }, [user?.id]);

  const returnFromProfile = useCallback(() => {
    if (profileReturn?.section) {
      setActiveSection(profileReturn.section);
    } else {
      setActiveSection("feed");
    }
    if (user?.id) {
      setProfileTargetUserId(Number(user.id));
    }
    setProfileReturn(null);
  }, [profileReturn, user?.id]);

  const openVerseHubFor = useCallback((verseKey) => {
    const key = String(verseKey || "").trim().toLowerCase();
    if (!key) return;
    setVerseHubIntent({ verseKey: key, at: Date.now() });
    setActiveSection("verses");
  }, []);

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
    profileReturn,
    profileShellBackground,
    verseShellBackground,
    openProfileForUser,
    openOwnProfile,
    returnFromProfile,
    setProfileShellBackground,
    setVerseShellBackground,
    verseHubIntent,
    verseBrowseMode,
    setVerseBrowseMode,
    toggleVerseBrowseMode,
    openVerseHubFor,
    clearVerseHubIntent,
    inboxFocusIntent,
    pushInboxFocusIntent,
    clearInboxFocusIntent,
  }), [
    user,
    activeSection,
    composerOpen,
    verseSettingsOpen,
    profileTargetUserId,
    profileReturn,
    profileShellBackground,
    verseShellBackground,
    openProfileForUser,
    openOwnProfile,
    returnFromProfile,
    setProfileShellBackground,
    setVerseShellBackground,
    verseHubIntent,
    verseBrowseMode,
    setVerseBrowseMode,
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
