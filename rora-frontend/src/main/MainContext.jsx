import { createContext, useState, useCallback, useMemo } from "react";
import { useAuth } from "../useAuth.js";

export const MainContext = createContext(null);

export default function MainProvider({ children }) {
  const { user } = useAuth();

  // ─── Navigation ────────────────────────────────────────────────────
  const [activeSection, setActiveSection] = useState("feed");

  // ─── Profile sidebar ──────────────────────────────────────────────
  const [profileOpen, setProfileOpen] = useState(false);

  // ─── Overlay management ────────────────────────────────────────────
  // overlay: { type: string, props: object } | null
  const [overlay, setOverlay] = useState(null);

  const openOverlay = useCallback((type, props = {}) => {
    setOverlay({ type, props });
  }, []);

  const closeOverlay = useCallback(() => {
    setOverlay(null);
  }, []);

  // ─── Search ────────────────────────────────────────────────────────
  // searchResult: { kind: "user"|"verse"|"error"|"placeholder", data: object } | null
  const [searchResult, setSearchResult] = useState(null);

  const clearSearch = useCallback(() => {
    setSearchResult(null);
  }, []);

  // ─── Feed refresh signal ───────────────────────────────────────────
  const [feedRefreshKey, setFeedRefreshKey] = useState(0);

  const triggerFeedRefresh = useCallback(() => {
    setFeedRefreshKey((k) => k + 1);
  }, []);

  // ─── Friend request flow ───────────────────────────────────────────
  // friendRequest: { state: "new"|"previous"|"mutual", username, profilePic } | null
  const [friendRequest, setFriendRequest] = useState(null);

  const openFriendRequest = useCallback((state, username, profilePic) => {
    setFriendRequest({ state, username, profilePic });
  }, []);

  const closeFriendRequest = useCallback(() => {
    setFriendRequest(null);
  }, []);

  // ─── Context value ─────────────────────────────────────────────────
  const value = useMemo(() => ({
    user,

    activeSection,
    setActiveSection,

    profileOpen,
    setProfileOpen,

    overlay,
    openOverlay,
    closeOverlay,

    searchResult,
    setSearchResult,
    clearSearch,

    feedRefreshKey,
    triggerFeedRefresh,

    friendRequest,
    openFriendRequest,
    closeFriendRequest,
  }), [
    user,
    activeSection,
    profileOpen,
    overlay,
    searchResult,
    feedRefreshKey,
    friendRequest,
    openOverlay,
    closeOverlay,
    clearSearch,
    triggerFeedRefresh,
    openFriendRequest,
    closeFriendRequest,
  ]);

  return (
    <MainContext.Provider value={value}>
      {children}
    </MainContext.Provider>
  );
}
