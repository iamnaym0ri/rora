import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  Compass,
  Heart,
  LibraryBig,
  Mail,
  MessageSquare,
  Orbit,
  Search,
  Settings,
  Settings2,
  SlidersHorizontal,
  UserCircle2,
} from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import axios from "../axios.jsx";
import MainProvider from "./MainContext.jsx";
import MainContent from "./MainContent.jsx";
import MainInboxOverlay from "./components/MainInboxOverlay.jsx";
import { normalizeFocusTarget, normalizeNavTarget } from "./inbox/inboxEventRegistry.js";
import useMainInbox from "./inbox/useMainInbox.js";
import { useMain } from "./useMain.js";
import { emitVerseClick } from "./verses/verseEvents.js";
import "./main.css";

const NAV_ITEMS = [
  { key: "feed", label: "Feed", Icon: Compass },
  { key: "messages", label: "Messages", Icon: MessageSquare },
  { key: "verses", label: "Verse Hub", Icon: Orbit },
  { key: "overview", label: "Overview", Icon: SlidersHorizontal },
  { key: "profile", label: "Profile", Icon: UserCircle2 },
];

const SECTION_SHELL_META = {
  feed: { titleSuffix: "Feed", placeholder: "Search users", searchMode: "users" },
  messages: { titleSuffix: "Messages", placeholder: "Search friends", searchMode: "users" },
  verses: { titleSuffix: "Verses", placeholder: "Search verses", searchMode: "verses" },
  overview: { titleSuffix: "Overview", placeholder: "Search users", searchMode: "users" },
  profile: { titleSuffix: "Profile", placeholder: "Search users", searchMode: "users" },
};

function TopChromeSearch({ searchQuery, setSearchQuery, onSubmit, placeholder }) {
  return (
    <form
      className="main-top-search"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <Search size={18} />
      <input
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={placeholder}
      />
    </form>
  );
}

function parseNumericId(...values) {
  for (const value of values) {
    const next = Number(value);
    if (Number.isFinite(next) && next > 0) return next;
  }
  return null;
}

function parseTextId(...values) {
  for (const value of values) {
    if (value == null) continue;
    const next = String(value).trim();
    if (next) return next;
  }
  return "";
}

function normalizeVerseKey(value) {
  return String(value || "").trim().toLowerCase();
}

function titleCaseVerse(value) {
  const key = normalizeVerseKey(value);
  if (!key) return "Verse";
  return key
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

function MainShellInner() {
  const navigate = useNavigate();
  const {
    activeSection,
    setActiveSection,
    user,
    profileTargetUserId,
    profileReturn,
    openOwnProfile,
    openProfileForUser,
    returnFromProfile,
    profileShellBackground,
    openVerseHubFor,
    verseBrowseMode,
    toggleVerseBrowseMode,
    pushInboxFocusIntent,
  } = useMain();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState({ users: [], verses: [], errors: [] });

  const [inboxOpen, setInboxOpen] = useState(false);
  const [verseSettingsOpen, setVerseSettingsOpen] = useState(false);
  const [verseSettingsState, setVerseSettingsState] = useState({ loading: false, joined: [], error: "" });
  const [updatingVerseSetting, setUpdatingVerseSetting] = useState("");
  const mailButtonRef = useRef(null);

  const {
    events: inboxEvents,
    filter: inboxFilter,
    loading: inboxLoading,
    loadingMore: inboxLoadingMore,
    error: inboxError,
    unreadCount: inboxUnreadCount,
    hasMore: inboxHasMore,
    pendingById: inboxPendingById,
    setFilter: setInboxFilter,
    refreshInbox,
    loadMore: loadMoreInbox,
    markEventRead: markInboxEventRead,
    markAllRead: markAllInboxRead,
    dismissEvent: dismissInboxEvent,
    actOnEvent: actOnInboxEvent,
  } = useMainInbox({ open: inboxOpen });

  const shellMeta = useMemo(
    () => SECTION_SHELL_META[activeSection] || SECTION_SHELL_META.feed,
    [activeSection]
  );

  const sectionLabel = useMemo(
    () => NAV_ITEMS.find((item) => item.key === activeSection)?.label || "Feed",
    [activeSection]
  );

  const heartbeat = useCallback(async () => {
    try {
      await axios.post("/rora/main/presence/heartbeat");
    } catch {
      // keep silent
    }
  }, []);

  useEffect(() => {
    heartbeat();
    const timer = setInterval(() => heartbeat(), 60000);
    return () => clearInterval(timer);
  }, [heartbeat]);

  useEffect(() => {
    setSearchOpen(false);
    setSearchResults({ users: [], verses: [], errors: [] });
  }, [activeSection]);

  useEffect(() => {
    setInboxOpen(false);
  }, [activeSection]);

  const closeInbox = useCallback(() => {
    setInboxOpen(false);
  }, []);

  const navigateInboxTarget = useCallback((event) => {
    const navTarget = normalizeNavTarget(event?.nav_target);
    const focusTarget = normalizeFocusTarget(event?.focus_target) || {};
    const route = String(navTarget?.route || "").trim().toLowerCase();
    const surface = String(focusTarget?.surface || "").trim().toLowerCase();
    const entityType = String(focusTarget?.entityType || "").trim().toLowerCase();

    const rememberFocus = (payload = {}) => {
      pushInboxFocusIntent({
        eventId: event?.id || null,
        navTarget,
        focusTarget,
        ...payload,
      });
    };

    if (surface === "messages" || route === "messages") {
      const threadId = parseTextId(
        focusTarget?.entityType === "thread" ? focusTarget?.entityId : null,
        navTarget?.threadId,
        navTarget?.thread_id
      );
      if (threadId) {
        try {
          sessionStorage.setItem("main.messages.openThreadId", threadId);
        } catch {
          // ignore storage failures
        }
      }
      rememberFocus({ surface: "messages" });
      setActiveSection("messages");
      return true;
    }

    if (route === "profile" || surface === "profile" || entityType === "user") {
      const userId = parseNumericId(navTarget?.userId, navTarget?.user_id, event?.target_id, event?.actor_id);
      if (userId) {
        rememberFocus({ surface: "profile", profileUserId: userId });
        openProfileForUser(userId);
        return true;
      }
    }

    const contentEntityId = parseTextId(
      focusTarget?.entityId,
      navTarget?.postId,
      navTarget?.post_id,
      event?.parent_id,
      event?.target_id
    );
    const contentEntityType = String(
      focusTarget?.entityType
      || event?.parent_type
      || event?.target_type
      || (route === "tweet" ? "tweet" : "post")
    ).trim().toLowerCase();
    const isContentEvent = route === "post"
      || route === "tweet"
      || surface === "feed"
      || ["post", "tweet", "comment"].includes(contentEntityType);

    if (isContentEvent && contentEntityId) {
      const profileUserId = parseNumericId(navTarget?.userId, navTarget?.user_id, event?.user_id, user?.id);
      const focusCommentId = parseTextId(focusTarget?.focusCommentId, navTarget?.commentId, navTarget?.comment_id);
      const focusParentCommentId = parseTextId(focusTarget?.focusParentCommentId);
      const action = parseTextId(focusTarget?.action) || (focusCommentId ? "scroll_to_comment" : "highlight");
      const view = parseTextId(focusTarget?.view, navTarget?.view) || (focusCommentId ? "comments" : "");

      rememberFocus({
        surface: "profile",
        profileUserId,
        mode: "content",
        fallbackReason: surface === "feed" ? "feed_focus_unavailable" : null,
        focusTarget: {
          surface: "profile",
          entityType: contentEntityType === "comment" ? "post" : contentEntityType,
          entityId: contentEntityId,
          action,
          view: view || undefined,
          focusCommentId: focusCommentId || undefined,
          focusParentCommentId: focusParentCommentId || undefined,
        },
      });

      if (profileUserId && Number(profileUserId) !== Number(user?.id)) {
        openProfileForUser(profileUserId);
      } else {
        openOwnProfile();
      }
      return true;
    }

    const targetType = String(event?.target_type || "").trim().toLowerCase();
    if (targetType === "user") {
      const userId = parseNumericId(event?.target_id, event?.actor_id);
      if (userId) {
        rememberFocus({ surface: "profile", profileUserId: userId });
        openProfileForUser(userId);
        return true;
      }
    }

    if (targetType === "post" || targetType === "tweet" || targetType === "comment") {
      const profileUserId = parseNumericId(event?.user_id, user?.id);
      rememberFocus({
        surface: "profile",
        profileUserId,
        mode: "content",
        focusTarget: {
          surface: "profile",
          entityType: targetType === "comment" ? "post" : targetType,
          entityId: parseTextId(event?.parent_id, event?.target_id),
          action: targetType === "comment" ? "scroll_to_comment" : "highlight",
          focusCommentId: targetType === "comment" ? parseTextId(event?.target_id) : undefined,
        },
      });
      if (profileUserId && Number(profileUserId) !== Number(user?.id)) {
        openProfileForUser(profileUserId);
      } else {
        openOwnProfile();
      }
      return true;
    }

    setActiveSection("feed");
    return false;
  }, [openOwnProfile, openProfileForUser, pushInboxFocusIntent, setActiveSection, user?.id]);

  const openInboxEvent = useCallback((event) => {
    if (!event) return;

    if (String(event?.status || "").toLowerCase() === "unread") {
      markInboxEventRead(event.id);
    }

    navigateInboxTarget(event);
    closeInbox();
  }, [closeInbox, markInboxEventRead, navigateInboxTarget]);

  const markInboxItemRead = useCallback((event) => {
    if (!event?.id) return;
    markInboxEventRead(event.id);
  }, [markInboxEventRead]);

  const dismissInboxItem = useCallback((event) => {
    if (!event?.id) return;
    dismissInboxEvent(event.id);
  }, [dismissInboxEvent]);

  const runInboxAction = useCallback((event, action) => {
    if (!event?.id || !action) return;
    actOnInboxEvent(event.id, action);
  }, [actOnInboxEvent]);

  const runSearch = useCallback(async () => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchOpen(false);
      setSearchResults({ users: [], verses: [], errors: [] });
      return;
    }

    setSearching(true);
    setSearchOpen(true);
    try {
      const users = [];
      const verses = [];
      const errors = [];

      if (shellMeta.searchMode === "users") {
        const userResult = await Promise.allSettled([
          axios.post("/rora/main/pullUser", { identifier: q }),
        ]);
        const result = userResult[0];
        if (result.status === "fulfilled" && result.value?.data?.fUser) {
          users.push(result.value.data.fUser);
        } else if (result.status === "rejected" && result.reason?.response?.status !== 404) {
          errors.push("User search unavailable");
        }
      }

      if (shellMeta.searchMode === "verses") {
        const verseResult = await Promise.allSettled([
          axios.get("/rora/main/verses/search", { params: { q } }),
        ]);
        const result = verseResult[0];
        if (result.status === "fulfilled") {
          verses.push(...(result.value?.data?.matches || []));
        } else {
          errors.push("Verse search unavailable");
        }
      }

      setSearchResults({ users, verses, errors });
    } finally {
      setSearching(false);
    }
  }, [searchQuery, shellMeta.searchMode]);

  const loadVerseSettings = useCallback(async () => {
    setVerseSettingsState({ loading: true, joined: [], error: "" });
    const mapJoinedRows = (rows, settingsContext = {}, directContext = {}) => {
      const defaultVerse = normalizeVerseKey(directContext?.defaultVerse || settingsContext?.defaultVerse);
      const pinned = new Set(
        (
          Array.isArray(directContext?.pinned) && directContext.pinned.length > 0
            ? directContext.pinned
            : (Array.isArray(settingsContext?.pinnedVerses) ? settingsContext.pinnedVerses : [])
        )
          .map((value) => normalizeVerseKey(value))
          .filter(Boolean)
      );
      const favourites = new Set(
        (
          Array.isArray(directContext?.favourites) && directContext.favourites.length > 0
            ? directContext.favourites
            : [
              ...(Array.isArray(settingsContext?.favouriteVerses) ? settingsContext.favouriteVerses : []),
              ...(Array.isArray(settingsContext?.favoriteVerses) ? settingsContext.favoriteVerses : []),
            ]
        )
          .map((value) => normalizeVerseKey(value))
          .filter(Boolean)
      );

      return (Array.isArray(rows) ? rows : [])
        .map((row) => {
          const key = normalizeVerseKey(
            row?.verseType
            || row?.versetype
            || row?.verseKey
            || row?.verse_key
          );
          if (!key) return null;
          return {
            verseType: key,
            title: String(row?.title || row?.displayName || "").trim() || titleCaseVerse(key),
            isDefault: row?.isDefault === true || row?.is_default === true || defaultVerse === key,
            isPinned: row?.isPinned === true || row?.is_pinned === true || pinned.has(key),
            isFavourite: row?.isFavourite === true || row?.isFavorite === true || favourites.has(key),
          };
        })
        .filter(Boolean)
        .sort((left, right) => {
          if (left.isDefault !== right.isDefault) return left.isDefault ? -1 : 1;
          if (left.isPinned !== right.isPinned) return left.isPinned ? -1 : 1;
          if (left.isFavourite !== right.isFavourite) return left.isFavourite ? -1 : 1;
          return left.title.localeCompare(right.title);
        });
    };

    try {
      const joinedListRes = await axios.get("/rora/main/verses/joined-list");
      setVerseSettingsState({
        loading: false,
        joined: mapJoinedRows(
          joinedListRes.data?.joined || [],
          {},
          {
            defaultVerse: joinedListRes.data?.defaultVerse,
            pinned: joinedListRes.data?.pinned,
            favourites: joinedListRes.data?.favourites,
          }
        ),
        error: "",
      });
      return;
    } catch (joinedListError) {
      const status = Number(joinedListError?.response?.status || 0);
      if (status !== 404 && status !== 405) {
        const message = joinedListError?.response?.data?.message || "Failed to load verse settings context.";
        toast.error(message);
        setVerseSettingsState({
          loading: false,
          joined: [],
          error: message,
        });
        return;
      }
    }

    try {
      const joinedRes = await axios.get("/rora/main/verses/joined");
      setVerseSettingsState({
        loading: false,
        joined: mapJoinedRows(joinedRes.data?.subaccounts || [], joinedRes.data?.settingsContext || {}),
        error: "",
      });
      return;
    } catch (joinedError) {
      const status = Number(joinedError?.response?.status || 0);
      if (status !== 404 && status !== 405) {
        const message = joinedError?.response?.data?.message || "Failed to load verse settings context.";
        toast.error(message);
        setVerseSettingsState({
          loading: false,
          joined: [],
          error: message,
        });
        return;
      }
    }

    try {
      const hubRes = await axios.get("/rora/main/verses/hub");
      setVerseSettingsState({
        loading: false,
        joined: mapJoinedRows(hubRes.data?.joined || [], hubRes.data?.settingsContext || {}),
        error: "",
      });
    } catch (hubError) {
      const message = hubError?.response?.data?.message || "Failed to load verse settings context.";
      toast.error(message);
      setVerseSettingsState({
        loading: false,
        joined: [],
        error: message,
      });
    }
  }, []);

  useEffect(() => {
    if (!verseSettingsOpen) return;
    loadVerseSettings();
  }, [loadVerseSettings, verseSettingsOpen]);

  const setDefaultVerse = useCallback(async (verseType) => {
    const key = normalizeVerseKey(verseType);
    if (!key) return;
    setUpdatingVerseSetting(`default:${key}`);
    try {
      await axios.post("/rora/main/verses/subaccounts/default", { verseType: key });
      toast.success(`${titleCaseVerse(key)} set as default`);
      await loadVerseSettings();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to set default verse.");
    } finally {
      setUpdatingVerseSetting("");
    }
  }, [loadVerseSettings]);

  const togglePinnedVerse = useCallback(async (verseType, pinned) => {
    const key = normalizeVerseKey(verseType);
    if (!key) return;
    setUpdatingVerseSetting(`pin:${key}`);
    try {
      await axios.post("/rora/main/verses/subaccounts/pin", { verseType: key, pinned: !pinned });
      toast.success(!pinned ? "Verse pinned" : "Verse unpinned");
      await loadVerseSettings();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to update pinned verses.");
    } finally {
      setUpdatingVerseSetting("");
    }
  }, [loadVerseSettings]);

  const toggleFavouriteVerse = useCallback(async (verseType, isFavourite) => {
    const key = normalizeVerseKey(verseType);
    if (!key) return;
    setUpdatingVerseSetting(`fav:${key}`);
    try {
      const res = await axios.post("/rora/main/verses/favourite", { verseType: key });
      const favourited = typeof res?.data?.favourited === "boolean"
        ? res.data.favourited
        : !isFavourite;
      toast.success(favourited ? "Verse favourited" : "Verse unfavourited");
      await loadVerseSettings();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to update favourite verses.");
    } finally {
      setUpdatingVerseSetting("");
    }
  }, [loadVerseSettings]);

  const leaveVerse = useCallback(async (verseType) => {
    const key = normalizeVerseKey(verseType);
    if (!key) return;
    setUpdatingVerseSetting(`leave:${key}`);
    try {
      await axios.post("/rora/main/verses/leave", { verseKey: key });
      toast.success("Verse left");
      await loadVerseSettings();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to leave verse.");
    } finally {
      setUpdatingVerseSetting("");
    }
  }, [loadVerseSettings]);

  const shellBackground = activeSection === "profile" ? profileShellBackground : null;
  const viewingOtherProfile = activeSection === "profile"
    && Number.isFinite(Number(profileTargetUserId))
    && Number(profileTargetUserId) !== Number(user?.id);

  return (
    <div
      className={`main-shell-root${shellBackground ? " has-shell-background" : ""}`}
      style={shellBackground ? { backgroundImage: `url(${shellBackground})` } : undefined}
    >
      <header className="main-top-chrome">
        <div className="main-top-left">
          <p className="main-brand-title">Rora.{shellMeta.titleSuffix}</p>
          <TopChromeSearch
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            onSubmit={runSearch}
            placeholder={shellMeta.placeholder}
          />
          <button
            ref={mailButtonRef}
            type="button"
            className={`main-mail-btn${inboxUnreadCount > 0 ? " has-unread" : ""}`}
            onClick={() => setInboxOpen((prev) => !prev)}
            aria-label="Open inbox"
            aria-expanded={inboxOpen}
            aria-controls="main-inbox-overlay"
          >
            <Mail size={18} />
            <span>{inboxUnreadCount > 99 ? "99+" : inboxUnreadCount}</span>
          </button>
        </div>

        <div className="main-top-right">
          {viewingOtherProfile ? (
            <button
              type="button"
              className="main-circle-btn main-top-profile-back-btn"
              aria-label="Back from profile"
              title="Back"
              onClick={() => {
                if (profileReturn?.section) {
                  returnFromProfile();
                } else {
                  openOwnProfile();
                }
              }}
            >
              <ChevronLeft size={18} />
            </button>
          ) : null}
          {activeSection === "verses" ? (
            <button
              type="button"
              className="main-top-browse-toggle"
              onClick={toggleVerseBrowseMode}
              aria-label={verseBrowseMode ? "Exit browse mode" : "Browse Library"}
              title={verseBrowseMode ? "Exit Browse Mode" : "Browse Library"}
            >
              <LibraryBig size={15} />
              <span>{verseBrowseMode ? "Exit Browse" : "Browse Library"}</span>
            </button>
          ) : null}
          <button
            type="button"
            className="main-circle-btn"
            onClick={() => setVerseSettingsOpen((v) => !v)}
            aria-label="Verse settings"
          >
            <Settings size={18} />
          </button>
          <button
            type="button"
            className="main-circle-btn"
            onClick={() => navigate("/settings")}
            aria-label="Main settings"
          >
            <Settings2 size={18} />
          </button>
        </div>
      </header>

      {searchOpen ? (
        <div className="main-search-overlay">
          <div className="main-search-card">
            <div className="main-search-card-head">
              <p>Search Results</p>
              <button type="button" onClick={() => setSearchOpen(false)}>Close</button>
            </div>
            {searching ? <p className="main-muted-copy">Searching...</p> : null}

            {searchResults.users.length > 0 ? (
              <>
                <p className="main-search-group-title">Users</p>
                {searchResults.users.map((row) => (
                  <button
                    key={`user-${row.id}`}
                    type="button"
                    className="main-search-row"
                    onClick={() => {
                      openProfileForUser(row.id);
                      setSearchOpen(false);
                    }}
                  >
                    <img src={row.pfp || ""} alt={row.username} />
                    <span>@{row.username}</span>
                  </button>
                ))}
              </>
            ) : null}

            {searchResults.verses.length > 0 ? (
              <>
                <p className="main-search-group-title">Verses</p>
                {searchResults.verses.map((row, index) => (
                  <button
                    key={`verse-${row.verseType || row.verseKey || index}`}
                    type="button"
                    className="main-search-row"
                    onClick={() => {
                      const verseKey = String(row.verseType || row.verseKey || "").trim().toLowerCase();
                      if (verseKey) {
                        void emitVerseClick({
                          verseKey,
                          surface: "search",
                          context: {
                            source: "search",
                            query: searchQuery.trim(),
                            rank: index + 1,
                            ui: "list",
                          },
                        });
                      }
                      openVerseHubFor(row.verseType || row.verseKey);
                      setSearchOpen(false);
                    }}
                  >
                    <span>{row.title || row.verseType}</span>
                  </button>
                ))}
              </>
            ) : null}

            {!searching && searchResults.users.length === 0 && searchResults.verses.length === 0 ? (
              <p className="main-muted-copy">No results found.</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {verseSettingsOpen ? (
        <div className="main-verse-settings-drawer">
          <div className="main-verse-settings-head">
            <h3>Verse Settings</h3>
            <button type="button" onClick={() => setVerseSettingsOpen(false)}>Close</button>
          </div>
          {verseSettingsState.loading ? (
            <p className="main-muted-copy">Loading...</p>
          ) : verseSettingsState.error ? (
            <div className="main-verse-settings-empty is-error">
              <p>{verseSettingsState.error}</p>
              <div className="main-verse-settings-footer-actions">
                <button
                  type="button"
                  className="main-verse-settings-cta"
                  onClick={() => {
                    void loadVerseSettings();
                  }}
                >
                  Retry
                </button>
                <button
                  type="button"
                  className="main-verse-settings-cta"
                  onClick={() => {
                    setVerseSettingsOpen(false);
                    navigate("/verse-settings");
                  }}
                >
                  Open Verse Settings
                </button>
              </div>
            </div>
          ) : verseSettingsState.joined.length === 0 ? (
            <div className="main-verse-settings-empty">
              <p>No verses joined yet. Join one from Verse Hub.</p>
              <div className="main-verse-settings-footer-actions">
                <button
                  type="button"
                  className="main-verse-settings-cta"
                  onClick={() => {
                    setVerseSettingsOpen(false);
                    setActiveSection("verses");
                  }}
                >
                  Open Verse Hub
                </button>
                <button
                  type="button"
                  className="main-verse-settings-cta"
                  onClick={() => {
                    setVerseSettingsOpen(false);
                    navigate("/verse-settings");
                  }}
                >
                  Open Verse Settings
                </button>
              </div>
            </div>
          ) : (
            <div className="main-verse-settings-list">
              <div className="main-verse-settings-default-row">
                <p>Default verse</p>
                <select
                  className="main-verse-settings-select"
                  value={verseSettingsState.joined.find((verse) => verse.isDefault)?.verseType || ""}
                  onChange={(event) => {
                    const value = normalizeVerseKey(event.target.value);
                    if (!value) return;
                    void setDefaultVerse(value);
                  }}
                  disabled={updatingVerseSetting.startsWith("default:")}
                >
                  <option value="" disabled>Choose a joined verse</option>
                  {verseSettingsState.joined.map((verse) => (
                    <option key={`default-opt-${verse.verseType}`} value={verse.verseType}>
                      {verse.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="main-verse-settings-pinned-row">
                <p>Quick pinned</p>
                <div className="main-verse-settings-pill-row">
                  {verseSettingsState.joined.filter((verse) => verse.isPinned).length > 0 ? (
                    verseSettingsState.joined
                      .filter((verse) => verse.isPinned)
                      .map((verse) => (
                        <span key={`pin-pill-${verse.verseType}`} className="main-verse-settings-pill">
                          {verse.title}
                        </span>
                      ))
                  ) : (
                    <span className="main-verse-settings-pill is-empty">No pinned verses yet</span>
                  )}
                </div>
              </div>

              {verseSettingsState.joined.map((verse) => {
                const verseKey = normalizeVerseKey(verse.verseType);
                return (
                  <div key={`vs-${verseKey}`} className="main-verse-settings-row">
                    <div>
                      <p>{verse.title || verseKey}</p>
                      <small>
                        {verse.isDefault
                          ? "Default"
                          : verse.isPinned
                            ? "Pinned"
                            : verse.isFavourite
                              ? "Favourite"
                              : "Joined"}
                      </small>
                    </div>
                    <div className="main-verse-settings-actions">
                      <button
                        type="button"
                        className="main-verse-settings-action-btn"
                        onClick={() => setDefaultVerse(verseKey)}
                        disabled={updatingVerseSetting === `default:${verseKey}` || verse.isDefault}
                      >
                        {verse.isDefault ? "Default" : "Set default"}
                      </button>
                      <button
                        type="button"
                        className="main-verse-settings-action-btn"
                        onClick={() => togglePinnedVerse(verseKey, verse.isPinned)}
                        disabled={updatingVerseSetting === `pin:${verseKey}`}
                      >
                        {verse.isPinned ? "Unpin" : "Pin"}
                      </button>
                      <button
                        type="button"
                        className={`main-verse-settings-action-btn is-heart${verse.isFavourite ? " is-on" : ""}`}
                        onClick={() => toggleFavouriteVerse(verseKey, verse.isFavourite)}
                        disabled={updatingVerseSetting === `fav:${verseKey}`}
                        aria-label={verse.isFavourite ? "Unfavourite verse" : "Favourite verse"}
                      >
                        <Heart size={13} />
                        <span>{verse.isFavourite ? "Favourited" : "Favourite"}</span>
                      </button>
                      <button
                        type="button"
                        className="main-verse-settings-action-btn"
                        onClick={() => {
                          setVerseSettingsOpen(false);
                          navigate(`/verse/${verseKey}`);
                        }}
                      >
                        Enter Verse
                      </button>
                      <button
                        type="button"
                        className="main-verse-settings-action-btn is-danger"
                        onClick={() => leaveVerse(verseKey)}
                        disabled={updatingVerseSetting === `leave:${verseKey}`}
                      >
                        {updatingVerseSetting === `leave:${verseKey}` ? "Leaving..." : "Leave"}
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="main-verse-settings-footer-actions">
                <button
                  type="button"
                  className="main-verse-settings-cta"
                  onClick={() => {
                    setVerseSettingsOpen(false);
                    navigate("/verse-settings");
                  }}
                >
                  Open Verse Settings
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      <MainInboxOverlay
        open={inboxOpen}
        anchorRef={mailButtonRef}
        onClose={closeInbox}
        filter={inboxFilter}
        onFilterChange={setInboxFilter}
        unreadCount={inboxUnreadCount}
        events={inboxEvents}
        loading={inboxLoading}
        loadingMore={inboxLoadingMore}
        hasMore={inboxHasMore}
        error={inboxError}
        pendingById={inboxPendingById}
        onRefresh={refreshInbox}
        onLoadMore={loadMoreInbox}
        onOpenEvent={openInboxEvent}
        onMarkRead={markInboxItemRead}
        onDismiss={dismissInboxItem}
        onAction={runInboxAction}
        onMarkAllRead={markAllInboxRead}
      />

      <main className={`main-shell-stage section-${activeSection}`}>
        <MainContent />
      </main>

      <nav className="main-bottom-dock">
        <div className="main-bottom-dock-inner">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`main-dock-btn${activeSection === item.key ? " is-active" : ""}${item.key === "verses" ? " is-verse" : ""}`}
              aria-label={item.label}
              title={item.label}
              onClick={() => {
                if (item.key === "profile") {
                  openOwnProfile();
                  return;
                }
                setActiveSection(item.key);
              }}
            >
              <item.Icon size={item.key === "verses" ? 24 : 22} />
            </button>
          ))}
        </div>
      </nav>

      <div className="main-shell-watermark">
        <span>{sectionLabel}</span>
      </div>
    </div>
  );
}

export default function MainShell() {
  return (
    <MainProvider>
      <MainShellInner />
    </MainProvider>
  );
}
