// Phase 1 — Aesthetic Verse phone shell (blueprint §Phone shell + nav).
// Owner: Verse runtime. Renders ONLY inside `.rora-verse-runtime.is-phone`
// when `data-archetype="aesthetic"` is set by verseNav.jsx. Does NOT import
// Main chrome / Main dock / MainContext, and is not allowed to render the
// desktop or tablet Aesthetic chrome — those code paths are gated by the
// branch in verseNav.jsx.
//
// Phase 3 update — full-screen Post Focus surface mounts inside the
// shell when either:
//   1. routeState.postFocus.postId is set (intent path), or
//   2. the URL matches `/verse/<verse>/feed/item?postId=…` (direct URL).
// While Post Focus is active the tab bar is hidden and the feed scroll
// position is preserved through routeState.phoneFeedScrollTop /
// phoneFeedScrollRestore so the user lands back exactly where they
// opened the post.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "../../axios.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import AestheticPhoneActivity from "./AestheticPhoneActivity.jsx";
import AestheticPhoneBoards from "./AestheticPhoneBoards.jsx";
import AestheticPhoneComposer from "./AestheticPhoneComposer.jsx";
import AestheticPhoneExplore from "./AestheticPhoneExplore.jsx";
import AestheticPhoneFeed from "./AestheticPhoneFeed.jsx";
import AestheticPhoneMessages, { AestheticPhoneMessagesDetailLayer } from "./AestheticPhoneMessages.jsx";
import AestheticPhonePostFocus from "./AestheticPhonePostFocus.jsx";
import AestheticPhoneProfile, { AestheticPhoneProfileLayer } from "./AestheticPhoneProfile.jsx";
import AestheticPhoneSettings from "./AestheticPhoneSettings.jsx";
import AestheticPhoneTopbar from "./AestheticPhoneTopbar.jsx";
import AestheticPhoneTabBar from "./AestheticPhoneTabBar.jsx";
import AestheticPhoneTracker from "./AestheticPhoneTracker.jsx";
import { useVerse, useVerseRuntime } from "../../verseContext.js";

const TAB_TO_PATH = {
  feed: "feed",
  explore: "explore",
  messages: "messages",
  you: "profile",
  activity: "activity",
};

const TAB_ORDER = ["feed", "explore", "messages", "you", "activity"];

// `you` is the runtime tab key; the desktop / tablet code path keeps using
// `/profile` so direct links + emitted intents from later phases stay
// compatible.
const PATH_TO_TAB = {
  feed: "feed",
  explore: "explore",
  messages: "messages",
  profile: "you",
  activity: "activity",
  item: "feed", // /feed/item — Post Focus owned by Feed tab semantically.
  compose: "feed", // /compose — full-screen route layer over the feed tab.
};

// Matches `/verse/<name>/feed/item` (with optional trailing slash / query).
const FEED_ITEM_PATH_REGEX = /\/feed\/item\/?$/i;
// Matches the bare `/verse/<name>/feed` landing (NOT `/feed/item`). Used by the
// deep-link URL-repair effect so it only acts on the cold-entry feed landing.
const FEED_LANDING_PATH_REGEX = /\/feed\/?$/i;
// Matches `/verse/<name>/compose` (Phase 4 — full-screen composer route).
const COMPOSE_PATH_REGEX = /\/compose\/?$/i;

function readTabFromPath(pathname) {
  const trimmed = String(pathname || "").replace(/\/+$/, "");
  const tail = trimmed.split("/").filter(Boolean).pop() || "";
  if (PATH_TO_TAB[tail]) return PATH_TO_TAB[tail];
  return "feed";
}

function readPostIdFromQuery(search) {
  try {
    const query = new URLSearchParams(search || "");
    const postId = query.get("postId") || query.get("focusPostId") || "";
    return postId ? String(postId).trim() : "";
  } catch {
    return "";
  }
}

const PLACEHOLDER_COPY = {
  feed: {
    eyebrow: "Phase 1 placeholder",
    title: "Your Aesthetic feed will live here.",
    body: "Phase 2 fills this with the editorial feed, lane chips, and pull-to-refresh. Today we just prove the shell holds.",
  },
  explore: {
    eyebrow: "Phase 1 placeholder",
    title: "Explore, search, and discovery — staged.",
    body: "Search field, ✦ moodboards, and the discovery rails land in Phase 2 alongside Feed.",
  },
  compose: {
    eyebrow: "Phase 1 placeholder",
    title: "Compose is the elevated center action.",
    body: "Phase 4 wires the real composer overlay. This Phase 1 body confirms the elevated tab routes correctly.",
  },
  messages: {
    eyebrow: "Phase 1 placeholder",
    title: "Rooms and DMs collapse into Messages.",
    body: "Phase 5 hosts threads, presence, and chat surfaces here. Phase 1 reserves the route + scroll slot.",
  },
  you: {
    eyebrow: "Phase 1 placeholder",
    title: "Your profile, boards, tracker, and settings.",
    body: "Phase 6 lays out Boards, Activity, Tracker, and Settings inside the You tab. Phase 1 reserves the home.",
  },
  activity: {
    eyebrow: "Phase 1 placeholder",
    title: "Activity inbox skeleton.",
    body: "Direct link `/verse/aesthetics/activity` restores into the shell so the bell badge has a destination later.",
  },
};

function AestheticPhonePlaceholderBody({ tab }) {
  const copy = PLACEHOLDER_COPY[tab] || PLACEHOLDER_COPY.feed;
  return (
    <section
      className="av-phone-placeholder"
      data-role="phone-tab-body"
      data-tab={tab}
      aria-labelledby={`av-phone-placeholder-title-${tab}`}
    >
      <div className="av-phone-placeholder__inner">
        <span className="av-phone-placeholder__eyebrow">{copy.eyebrow}</span>
        <h2
          id={`av-phone-placeholder-title-${tab}`}
          className="av-phone-placeholder__title"
        >
          {copy.title}
        </h2>
        <p className="av-phone-placeholder__body">{copy.body}</p>
      </div>
    </section>
  );
}

function clearPhoneRouteLayers(state = {}) {
  const next = { ...(state || {}) };
  delete next.phoneYouScreen;
  delete next.phoneBoardDetailId;
  delete next.phoneBoardReadOnly;
  delete next.phoneBoardOwnerSubAccId;
  delete next.phoneSettingsSection;
  delete next.phoneProfileStack;
  delete next.postFocus;
  delete next.postFocusReturnTo;
  delete next.activeDmThreadId;
  delete next.activeDmThreadLabel;
  delete next.activeRoomId;
  delete next.activeRoomKey;
  delete next.activeRoomLabel;
  delete next.activeRoom;
  delete next.chatMode;
  return next;
}

function clearPhoneProfileStack(state = {}) {
  const next = { ...(state || {}) };
  delete next.phoneProfileStack;
  return next;
}

export default function AestheticPhoneShell({ verseName }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { routeState, setRouteState, emitIntent } = useVerse();
  const runtime = useVerseRuntime();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType) || "aesthetics";
  const verseId = runtime.verseId;
  const [activityUnread, setActivityUnread] = useState(0);
  const contentRef = useRef(null);

  const pathTab = readTabFromPath(location.pathname);
  const phoneTab = routeState?.phoneTab || pathTab;

  // Phase 3 — derive post-focus state from BOTH the URL and routeState.
  // URL is source of truth (so direct-link + browser back work). When
  // only the URL has the postId, we seed routeState.postFocus via
  // OPEN_POST_FOCUS so the rest of the runtime sees a consistent slice.
  const onPostFocusUrl = useMemo(
    () => FEED_ITEM_PATH_REGEX.test(String(location.pathname || "")),
    [location.pathname]
  );
  const urlPostId = useMemo(
    () => (onPostFocusUrl ? readPostIdFromQuery(location.search) : ""),
    [onPostFocusUrl, location.search]
  );
  const statePostId = String(routeState?.postFocus?.postId || "").trim();
  // Post Focus is open when EITHER the URL says so (direct link / browser
  // back) OR routeState.postFocus is populated. The state branch matters for
  // cold-entry deep links (DM "open verse post" → `/feed?focusPostId=X`):
  // verseNav fires OPEN_POST_FOCUS which sets routeState.postFocus, but its
  // `/feed/item` URL navigation can lose a race against the focusPostId
  // cleanup/verseId-sync effects (designed for desktop, where the pathname
  // stays on /feed). Keying off the committed state makes the surface open
  // reliably; the effect below then repairs the URL to /feed/item so browser
  // back + scroll restoration still work.
  const postFocusOpen = Boolean(statePostId || (onPostFocusUrl && urlPostId));

  // URL repair for the deep-link race described above. When postFocus is open
  // by state but the URL is still the bare /feed landing, drive it to
  // /feed/item so the shell's URL contract (FEED_ITEM_PATH_REGEX) holds.
  // Scoped to the /feed landing (not /feed/item, and not other tabs) so it
  // only acts on the cold-entry deep link and never fights a Post Focus close
  // that returns to a different surface.
  const onFeedLandingUrl = useMemo(
    () => FEED_LANDING_PATH_REGEX.test(String(location.pathname || "")),
    [location.pathname]
  );
  useEffect(() => {
    if (!statePostId || onPostFocusUrl || !onFeedLandingUrl) return;
    navigate(
      `/verse/${encodeURIComponent(verseName)}/feed/item?postId=${encodeURIComponent(statePostId)}`,
      { replace: true, state: routeState }
    );
  }, [statePostId, onPostFocusUrl, onFeedLandingUrl, navigate, verseName, routeState]);

  // Phase 4 — derive composer-open state from the URL pattern + optional
  // routeState slice. URL is the source of truth so direct-link entry
  // ("/verse/aesthetics/compose") and browser back behave naturally.
  // The composer reads its own ?postId= for edit mode internally.
  const onComposeUrl = useMemo(
    () => COMPOSE_PATH_REGEX.test(String(location.pathname || "")),
    [location.pathname]
  );
  const composerOpen = onComposeUrl;
  // Direct-URL edit seed. The verseNav state-sync useEffects fire
  // `navigate(".", { replace: true })` on mount which strips the
  // search-string in React Router v7 — and that can happen BEFORE the
  // shell's seed effect runs. We therefore capture the postId from
  // window.location.search SYNCHRONOUSLY on first render and stamp
  // routeState.composerPostId so the composer never sees an empty
  // edit slice.
  // Capture synchronously every time onComposeUrl becomes true and we
  // haven't captured yet for this entry. Reset on close so a later
  // re-entry captures freshly. Using a ref + conditional render-time
  // assignment is the only way to read the search-string before
  // verseNav's state-sync effects strip it via `navigate(".")`.
  const composeMountPostIdRef = useRef("");
  const composeMountCapturedRef = useRef(false);
  if (onComposeUrl && !composeMountCapturedRef.current) {
    composeMountPostIdRef.current =
      readPostIdFromQuery(location.search) ||
      (typeof window !== "undefined"
        ? readPostIdFromQuery(window.location.search)
        : "");
    composeMountCapturedRef.current = true;
  } else if (!onComposeUrl && composeMountCapturedRef.current) {
    composeMountCapturedRef.current = false;
    composeMountPostIdRef.current = "";
  }
  useEffect(() => {
    if (!onComposeUrl) return;
    const captured = composeMountPostIdRef.current || "";
    if (!captured) return;
    if (String(routeState?.composerPostId || "") === captured) return;
    setRouteState((s) => ({
      ...(s || {}),
      composerMode: "edit",
      composerPostId: captured,
    }));
  }, [onComposeUrl, routeState?.composerPostId, setRouteState]);

  // Keep `routeState.phoneTab` in sync with the URL so direct links restore.
  useEffect(() => {
    if (onPostFocusUrl && routeState?.postFocusReturnTo) return;
    if (routeState?.phoneTab === pathTab) return;
    setRouteState((s) => ({ ...(s || {}), phoneTab: pathTab }));
  }, [onPostFocusUrl, pathTab, routeState?.phoneTab, routeState?.postFocusReturnTo, setRouteState]);

  // Phase 3 — direct URL restoration. If the user lands on
  // /feed/item?postId=X without going through Feed first, seed
  // routeState.postFocus so AestheticPhonePostFocus can fetch the
  // post detail and the back path knows where to return.
  //
  // Race-condition guard: CLOSE_POST_FOCUS clears `routeState.postFocus`
  // synchronously and then schedules the `/feed` URL change via React
  // Router. Between those two steps React re-runs this effect with the
  // NEW state but the OLD pathname, which made us re-fire OPEN_POST_FOCUS
  // and clobbered the close. `seededPostIdRef` records the postId we've
  // already seeded for the active URL so we never re-seed the same value
  // mid-close. It resets the moment the URL leaves `/feed/item`.
  const seededPostIdRef = useRef("");
  useEffect(() => {
    if (!onPostFocusUrl) {
      // Reset the gate the moment the URL leaves /feed/item so the next
      // direct visit can seed again.
      seededPostIdRef.current = "";
      return;
    }
    if (!urlPostId) return;
    // Already gated for this postId — never re-seed mid-close even when
    // routeState transiently shows postFocus=null before the URL update
    // commits.
    if (seededPostIdRef.current === urlPostId) return;
    if (statePostId === urlPostId) {
      // State already matches the URL (e.g. OPEN_POST_FOCUS fired from
      // the feed card). Record it as seeded so a later close doesn't
      // trigger a redundant re-seed during the URL-flush race.
      seededPostIdRef.current = urlPostId;
      return;
    }
    // True direct-URL entry: seed routeState.postFocus.
    seededPostIdRef.current = urlPostId;
    emitIntent({
      type: "OPEN_POST_FOCUS",
      from: "AestheticPhoneShell",
      payload: { postId: urlPostId, verseType: verseName },
      meta: { source: "phone_direct_url" },
    });
  }, [onPostFocusUrl, urlPostId, statePostId, emitIntent, verseName]);

  // Keyboard-aware tab bar hide. `useKeyboardInset` on verseNav.jsx writes
  // `--mobile-keyboard-inset` onto the runtime root; keep this mirror fresh
  // across every viewport/focus signal mobile browsers use while the keyboard
  // rises or clears.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return undefined;
    const sync = () => {
      const root = document.querySelector(
        '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]'
      );
      if (!root) {
        setKeyboardOpen(false);
        return;
      }
      const raw = getComputedStyle(root).getPropertyValue("--mobile-keyboard-inset");
      const inset = Number.parseInt(String(raw || "").trim(), 10) || 0;
      setKeyboardOpen(inset > 80);
    };
    sync();
    window.visualViewport.addEventListener("resize", sync);
    window.visualViewport.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);
    window.addEventListener("focusin", sync);
    window.addEventListener("focusout", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.visualViewport.removeEventListener("resize", sync);
      window.visualViewport.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
      window.removeEventListener("focusin", sync);
      window.removeEventListener("focusout", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  const handleSelect = useCallback(
    (nextTab, statePatch = {}) => {
      // Phase 4 — Compose is not a tab body, it is a full-screen route-
      // like surface. Route the elevated center action through the
      // existing `OPEN_POST_MODAL` intent so the runtime owns navigation
      // (verseNav.jsx phone branch maps it to /verse/<verse>/compose).
      if (nextTab === "compose") {
        emitIntent({
          type: "OPEN_POST_MODAL",
          from: "AestheticPhoneShell",
          payload: {
            mode: "create",
            verseType: verseName,
          },
          meta: { source: "phone_tabbar" },
        });
        return;
      }
      const path = TAB_TO_PATH[nextTab] || "feed";
      const nextState = {
        ...clearPhoneRouteLayers(routeState || {}),
        ...statePatch,
        phoneTab: nextTab,
      };
      setRouteState(nextState);
      // `replace: true` matches blueprint rule "tab switches do not stack".
      navigate(`/verse/${verseName}/${path}`, {
        replace: true,
        state: nextState,
      });
    },
    [emitIntent, navigate, routeState, setRouteState, verseName]
  );

  const handleOpenSearch = useCallback(() => {
    handleSelect("explore", { phoneSearchFocus: true });
  }, [handleSelect]);

  const renderedTab = useMemo(() => phoneTab, [phoneTab]);

  const handleOpenActivity = useCallback(() => {
    handleSelect("activity", { phoneReturnTab: renderedTab === "activity" ? "you" : renderedTab });
  }, [handleSelect, renderedTab]);

  const previousTabRef = useRef(renderedTab);
  const scrollResetTabRef = useRef(renderedTab);
  const [routeMotion, setRouteMotion] = useState({ phase: "idle", direction: "forward" });

  useEffect(() => {
    const previous = previousTabRef.current;
    if (previous === renderedTab) return undefined;
    const previousIndex = TAB_ORDER.indexOf(previous);
    const nextIndex = TAB_ORDER.indexOf(renderedTab);
    const direction = previousIndex >= 0 && nextIndex >= 0 && nextIndex < previousIndex ? "back" : "forward";
    previousTabRef.current = renderedTab;
    setRouteMotion({ phase: "enter", direction });
    const timer = window.setTimeout(() => {
      setRouteMotion((current) => (
        current.direction === direction ? { phase: "idle", direction } : current
      ));
    }, 280);
    return () => window.clearTimeout(timer);
  }, [renderedTab]);

  useEffect(() => {
    if (scrollResetTabRef.current === renderedTab) return;
    scrollResetTabRef.current = renderedTab;
    const content = contentRef.current;
    if (!content) return;
    if (renderedTab === "feed" && Number(routeState?.phoneFeedScrollRestore || 0) > 0) return;
    try {
      content.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } catch {
      content.scrollTop = 0;
    }
  }, [renderedTab, routeState?.phoneFeedScrollRestore]);

  const handleReturnToFeed = useCallback(
    (statePatch = {}) => {
      handleSelect("feed", { phoneSearchFocus: false, ...statePatch });
    },
    [handleSelect]
  );

  const fetchActivityUnread = useCallback(async () => {
    try {
      const response = await axios.get("/verses/activity/unread-count", {
        params: { verseType, verseId },
      });
      setActivityUnread(Number(response.data?.unread || 0) || 0);
    } catch {
      setActivityUnread(0);
    }
  }, [verseId, verseType]);

  useEffect(() => {
    void fetchActivityUnread();
  }, [fetchActivityUnread, routeState?.activityUnreadNonce]);

  const bumpActivityUnread = useCallback(() => {
    setRouteState((state) => ({
      ...(state || {}),
      activityUnreadNonce: Number(state?.activityUnreadNonce || 0) + 1,
    }));
  }, [setRouteState]);

  const openYouScreen = useCallback(
    (screen, options = {}) => {
      const nextState = {
        ...(routeState || {}),
        phoneTab: "you",
        phoneYouScreen: screen,
        phoneBoardDetailId: options.boardId || null,
        phoneBoardReadOnly: options.readOnly === true,
        phoneBoardOwnerSubAccId: options.subAccId || null,
        phoneSettingsSection: options.section || null,
      };
      setRouteState(nextState);
      navigate(`/verse/${verseName}/profile`, { state: nextState });
    },
    [navigate, routeState, setRouteState, verseName]
  );

  const closeYouScreen = useCallback(() => {
    const nextState = { ...(routeState || {}), phoneTab: "you" };
    delete nextState.phoneYouScreen;
    delete nextState.phoneBoardDetailId;
    delete nextState.phoneBoardReadOnly;
    delete nextState.phoneBoardOwnerSubAccId;
    delete nextState.phoneSettingsSection;
    setRouteState(nextState);
    navigate(`/verse/${verseName}/profile`, { replace: true, state: nextState });
  }, [navigate, routeState, setRouteState, verseName]);

  const openBoardsDetail = useCallback(
    (boardId, options = {}) => {
      if (!boardId) return;
      openYouScreen("boards", {
        boardId,
        readOnly: options.readOnly === true,
        subAccId: options.subAccId || null,
      });
    },
    [openYouScreen]
  );

  const closeActivity = useCallback(() => {
    const returnTab = routeState?.phoneReturnTab && routeState.phoneReturnTab !== "activity"
      ? routeState.phoneReturnTab
      : "you";
    handleSelect(returnTab, { phoneReturnTab: null });
  }, [handleSelect, routeState?.phoneReturnTab]);

  const closeProfileStack = useCallback(() => {
    const nextState = clearPhoneProfileStack(routeState || {});
    setRouteState(nextState);
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      { replace: true, state: nextState }
    );
  }, [location.hash, location.pathname, location.search, navigate, routeState, setRouteState]);

  // Phase 3 — remember the feed scroll position whenever the user
  // opens Post Focus. The feed itself reads phoneFeedScrollRestore on
  // mount to put the user back where they were.
  const handleRequestPostFocus = useCallback(() => {
    const content = contentRef.current;
    if (!content) return 0;
    return content.scrollTop || 0;
  }, []);

  const renderBody = () => {
    if (renderedTab === "feed") {
      return (
        <AestheticPhoneFeed
          onOpenExplore={() => handleSelect("explore")}
          getScrollContainer={() => contentRef.current}
          onBeforeOpenPostFocus={handleRequestPostFocus}
        />
      );
    }
    if (renderedTab === "explore") {
      return (
        <AestheticPhoneExplore
          searchFocus={routeState?.phoneSearchFocus === true}
          onReturnToFeed={handleReturnToFeed}
        />
      );
    }
    if (renderedTab === "messages") {
      return <AestheticPhoneMessages verseName={verseName} />;
    }
    if (renderedTab === "you") {
      return (
        <AestheticPhoneProfile
          onOpenScreen={openYouScreen}
          onOpenActivity={handleOpenActivity}
          onOpenBoardsDetail={openBoardsDetail}
        />
      );
    }
    // The "activity" tab key is never reached by tab-bar selection; it is
    // only the URL pseudo-tab used by the topbar bell and direct URLs. The
    // real surface mounts as the `AestheticPhoneActivity` full-screen layer
    // below the tabbar, so we render nothing in the tab body slot to avoid
    // exposing the Phase 1 placeholder copy if the layer fails to mount.
    if (renderedTab === "activity") return null;
    return <AestheticPhonePlaceholderBody tab={renderedTab} />;
  };

  // Phase 5 — Messages full-screen detail covers the viewport while either
  // a room chat or DM thread is active. Same tab-bar hide rule as Phase 3
  // Post Focus / Phase 4 Composer.
  const messagesDetailOpen = useMemo(() => {
    if (renderedTab !== "messages") return false;
    if (routeState?.activeDmThreadId) return true;
    if (routeState?.chatMode === "room") return true;
    if (Number(routeState?.activeRoomId || 0) > 0) return true;
    const key = String(routeState?.activeRoomKey || "").trim();
    return key.length > 0 && key !== "__pm__";
  }, [
    renderedTab,
    routeState?.activeDmThreadId,
    routeState?.chatMode,
    routeState?.activeRoomId,
    routeState?.activeRoomKey,
  ]);

  const phoneYouScreen = String(routeState?.phoneYouScreen || "");
  const boardsOpen = phoneYouScreen === "boards";
  const trackerOpen = phoneYouScreen === "tracker";
  const settingsOpen = phoneYouScreen === "settings";
  const activityOpen = renderedTab === "activity";
  const profileStackOpen = Boolean(routeState?.phoneProfileStack?.subAccId || routeState?.phoneProfileStack?.id);
  const phase6FullRouteOpen =
    boardsOpen || trackerOpen || settingsOpen || activityOpen || profileStackOpen;

  // While Post Focus OR the Composer OR a Messages detail OR a Phase 6 full
  // route is mounted we hide the bottom tab bar so the route owns the
  // viewport. The tab bar still hides on keyboard rise as before.
  const tabBarHidden = keyboardOpen || postFocusOpen || composerOpen || messagesDetailOpen || phase6FullRouteOpen;

  return (
    <div
      className="av-phone-shell"
      data-role="phone-shell"
      data-active-tab={renderedTab}
      data-keyboard-open={keyboardOpen ? "true" : "false"}
      data-post-focus-open={postFocusOpen ? "true" : "false"}
      data-composer-open={composerOpen ? "true" : "false"}
      data-messages-detail-open={messagesDetailOpen ? "true" : "false"}
      data-phase6-fullroute-open={phase6FullRouteOpen ? "true" : "false"}
      data-route-phase={routeMotion.phase}
      data-route-direction={routeMotion.direction}
    >
      <AestheticPhoneTopbar
        activeTab={renderedTab}
        onOpenSearch={handleOpenSearch}
        onOpenActivity={handleOpenActivity}
        unreadActivity={activityUnread}
      />

      <main
        ref={contentRef}
        className="av-phone-content"
        data-role="phone-content"
        data-tab={renderedTab}
        data-post-focus-open={postFocusOpen ? "true" : "false"}
        data-composer-open={composerOpen ? "true" : "false"}
        aria-hidden={postFocusOpen || composerOpen || phase6FullRouteOpen ? "true" : undefined}
      >
        <div
          key={renderedTab}
          className="av-phone-routePane"
          data-role="phone-tab-pane"
          data-tab={renderedTab}
        >
          {renderBody()}
        </div>
      </main>

      {activityOpen ? (
        <AestheticPhoneActivity
          onClose={closeActivity}
          onOpenBoardsDetail={openBoardsDetail}
          onUnreadChanged={bumpActivityUnread}
        />
      ) : null}

      {postFocusOpen ? (
        <AestheticPhonePostFocus
          key={urlPostId || statePostId}
          postId={urlPostId || statePostId}
          verseType={routeState?.postFocus?.verseType || verseName}
          initialPost={routeState?.postFocus?.post || null}
        />
      ) : null}

      {profileStackOpen ? (
        <AestheticPhoneProfileLayer
          onClose={closeProfileStack}
          onOpenBoardsDetail={openBoardsDetail}
        />
      ) : null}

      {boardsOpen ? (
        <AestheticPhoneBoards
          onClose={closeYouScreen}
          initialBoardId={routeState?.phoneBoardDetailId || null}
          readOnly={routeState?.phoneBoardReadOnly === true}
          ownerSubAccId={routeState?.phoneBoardOwnerSubAccId || null}
        />
      ) : null}

      {trackerOpen ? <AestheticPhoneTracker onClose={closeYouScreen} /> : null}

      {settingsOpen ? (
        <AestheticPhoneSettings
          onClose={closeYouScreen}
          initialSection={routeState?.phoneSettingsSection || "identity"}
        />
      ) : null}

      {composerOpen ? (
        <AestheticPhoneComposer verseName={verseName} />
      ) : null}

      {messagesDetailOpen ? (
        <AestheticPhoneMessagesDetailLayer verseName={verseName} />
      ) : null}

      <AestheticPhoneTabBar
        activeTab={renderedTab}
        onSelect={handleSelect}
        hidden={tabBarHidden}
      />
    </div>
  );
}
