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
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import AestheticPhoneActivity from "./AestheticPhoneActivity.jsx";
import AestheticPhoneBoards from "./AestheticPhoneBoards.jsx";
import AestheticPhoneComposer from "./AestheticPhoneComposer.jsx";
import AestheticPhoneExplore from "./AestheticPhoneExplore.jsx";
import AestheticPhoneFeed from "./AestheticPhoneFeed.jsx";
import AestheticPhoneMessages, { AestheticPhoneMessagesDetailLayer } from "./AestheticPhoneMessages.jsx";
import AestheticPhonePostFocus from "./AestheticPhonePostFocus.jsx";
import AestheticPhoneProfile from "./AestheticPhoneProfile.jsx";
import AestheticPhoneConnections from "./AestheticPhoneConnections.jsx";
import AestheticPhoneSettings from "./AestheticPhoneSettings.jsx";
import AestheticPhoneTopbar from "./AestheticPhoneTopbar.jsx";
import AestheticPhoneTabBar from "./AestheticPhoneTabBar.jsx";
import AestheticPhoneTracker from "./AestheticPhoneTracker.jsx";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import useDismissLayer from "../../platform/useDismissLayer.js";
import { escapeTopModal } from "../../platform/backStack.js";
import { isAestheticRoomRoute } from "./aestheticRooms.js";
import { setVerseReducedMotion } from "../../platform/motionPreference.js";
import { slideAestheticBack } from "./aestheticSlideBack.js";
import useAestheticNotices from "./useAestheticNotices.js";
import { usePersonaHeartbeat } from "../../platform/personaPresence.js";
import AestheticNoticeIsland from "./AestheticNoticeIsland.jsx";
import { openActivityTarget } from "./aestheticPhoneUtils.js";
import useVerseLiveStats from "../useVerseLiveStats.js";
import { useVerseExitTransition } from "../verseExitTransition.js";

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
  board: "you",
  boards: "you",
  tracker: "you",
  settings: "you",
  item: "feed", // /feed/item — Post Focus owned by Feed tab semantically.
  compose: "feed", // /compose — full-screen route layer over the feed tab.
};

const PATH_TO_YOU_SCREEN = {
  board: "boards",
  boards: "boards",
  tracker: "tracker",
  settings: "settings",
};

const YOU_SCREEN_TO_PATH = {
  boards: "boards",
  tracker: "tracker",
  settings: "settings",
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

function readYouScreenFromPath(pathname) {
  const trimmed = String(pathname || "").replace(/\/+$/, "");
  const tail = trimmed.split("/").filter(Boolean).pop() || "";
  return PATH_TO_YOU_SCREEN[tail] || "";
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

export default function AestheticPhoneShell({ verseName, keyboardOpen = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { routeState, setRouteState, emitIntent, verseSettings } = useVerse();
  // Refinement list 02 (owner, 22 Nov 2026): leaving the Verse for Main plays its exit (verseExitTransition.js).
  useVerseExitTransition();
  // Release 2.2.18 (owner item 12): the Verse's "Reduce motion" setting works on the phone. While this shell shows
  // with it on, the app's motion check says reduced and the page's CSS drops animations (motionPreference.js).
  const verseReduceMotion = Boolean(verseSettings?.ui?.reduceMotion);
  useEffect(() => {
    setVerseReducedMotion(verseReduceMotion);
    return () => setVerseReducedMotion(false);
  }, [verseReduceMotion]);
  const runtime = useVerseRuntime();
  // Refinement list 02 (owner, 22 Nov 2026): the feed, post focus, profile and explore counts follow live stats.
  useVerseLiveStats({ verseId: runtime?.verseId });
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType) || "aesthetics";
  const verseId = runtime.verseId;
  const contentRef = useRef(null);

  const pathTab = readTabFromPath(location.pathname);
  // The URL is the synchronous navigation authority. `routeState.phoneTab`
  // remains useful return metadata, but letting it win here showed the wrong
  // tab for one paint on direct entry and browser Back.
  const phoneTab = pathTab;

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

  // Release 2.2.18 (item 5, the owner's deep-link rule): the post this Verse was entered on (Enter from Main's feed or
  // Saved, `/feed/item?postId=`, or a DM's shared post, `/feed?focusPostId=`) is the destination itself. It shows at
  // once instead of rising over the feed, which let the feed show through for a moment. Read once, at the shell's
  // first render; after that post closes, posts open with their usual rise.
  const arrivalPostIdRef = useRef(null);
  const arrivalShownRef = useRef(false);
  if (arrivalPostIdRef.current === null) {
    const entryQuery = new URLSearchParams(String(location.search || ""));
    arrivalPostIdRef.current = String((onPostFocusUrl ? urlPostId : "") || entryQuery.get("focusPostId") || "").trim();
  }
  const focusPostId = urlPostId || statePostId;
  const postFocusArrival = postFocusOpen && Boolean(arrivalPostIdRef.current) && String(focusPostId) === arrivalPostIdRef.current;
  useEffect(() => {
    if (postFocusArrival) arrivalShownRef.current = true;
    else if (arrivalShownRef.current && !postFocusOpen) { arrivalPostIdRef.current = ""; arrivalShownRef.current = false; }
  }, [postFocusArrival, postFocusOpen]);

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

  // The runtime passes the same inset state it publishes to CSS. Reading CSS
  // during viewport/focus events races that publisher's animation frame and
  // misses Android's native-only reports, leaving navigation hidden on dismiss.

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
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      setRouteMotion({ phase: "idle", direction });
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setRouteMotion((current) => (
        current.direction === direction ? { phase: "idle", direction } : current
      ));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [renderedTab]);

  const finishRouteMotion = useCallback(() => {
    setRouteMotion((current) => (
      current.phase === "enter" ? { ...current, phase: "idle" } : current
    ));
  }, []);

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
      const path = YOU_SCREEN_TO_PATH[screen] || "profile";
      navigate(`/verse/${verseName}/${path}`, { state: nextState });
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
          onOpenConnections={openConnections}
        />
      );
    }
    // The "activity" tab key is never reached by tab-bar selection; it is
    // only the URL pseudo-tab used by the topbar bell and direct URLs. The
    // real surface mounts as the `AestheticPhoneActivity` full-screen layer
    // below the tabbar, so we render nothing in the tab body slot to avoid
    // exposing the Phase 1 placeholder copy if the layer fails to mount.
    if (renderedTab === "activity") return null;
    return null;
  };

  // Phase 5 — Messages full-screen detail covers the viewport while either
  // a room chat or DM thread is active. Same tab-bar hide rule as Phase 3
  // Post Focus / Phase 4 Composer.
  const messagesDetailOpen = useMemo(() => {
    if (renderedTab !== "messages") return false;
    if (routeState?.activeDmThreadId) return true;
    // Release 2.2.17 (owner item 17): rooms are off in the Aesthetic Verse; a stale room route is not a detail.
    return isAestheticRoomRoute({
      chatMode: routeState?.chatMode,
      activeRoomId: routeState?.activeRoomId,
      activeRoomKey: routeState?.activeRoomKey,
    });
  }, [
    renderedTab,
    routeState?.activeDmThreadId,
    routeState?.chatMode,
    routeState?.activeRoomId,
    routeState?.activeRoomKey,
  ]);

  const pathYouScreen = readYouScreenFromPath(location.pathname);
  const phoneYouScreen = pathYouScreen || String(routeState?.phoneYouScreen || "");
  const boardsOpen = phoneYouScreen === "boards";
  const trackerOpen = phoneYouScreen === "tracker";
  const settingsOpen = phoneYouScreen === "settings";
  const activityOpen = renderedTab === "activity";
  // Release 2.2.18 (owner item 19): someone's profile and a followers / following list open as a stack of pages, so
  // a profile opened from a list returns to the list, and that profile's own lists open above it, Instagram-style.
  // A profile still opens through OPEN_USER_OVERLAY (verseNav sets routeState.phoneProfileStack); each new one is put
  // on top. Back, the page's arrow and the edge swipe take one page off. When verseNav clears the profile (opening a
  // chat or a post, changing tab) the stack goes with it, as before.
  const [pageStack, setPageStack] = useState([]);
  const stackProfile = routeState?.phoneProfileStack || null;
  const stackProfileId = stackProfile?.subAccId || stackProfile?.id || null;
  const stackProfileKey = stackProfileId ? `profile:${stackProfileId}:${stackProfile?.openedAt || ""}` : "";
  useEffect(() => {
    if (!stackProfileKey) {
      setPageStack((pages) => (pages.length ? [] : pages));
      return;
    }
    setPageStack((pages) => (pages.some((page) => page.key === stackProfileKey) ? pages : [
      ...pages,
      { kind: "profile", key: stackProfileKey, subAccId: stackProfileId, tab: stackProfile?.tab || "posts" },
    ]));
  // The key carries the profile and when it was opened.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stackProfileKey]);
  const profileStackOpen = pageStack.length > 0;

  // Release 2.2.18 (owner item 17): the bell, the Messages badge and the notice island stay live while you are in the
  // Verse (useAestheticNotices.js).
  const notices = useAestheticNotices({
    verseType,
    verseId,
    activeThreadId: routeState?.activeDmThreadId || null,
    viewingActivity: activityOpen,
    refreshNonce: Number(routeState?.activityUnreadNonce || 0),
  });
  const { activityUnread, dmUnread, refresh: refreshNotices, dismiss: dismissNotice } = notices;
  // Release 2.2.18 (owner item 20): while you are in the Verse, your persona is active (idle after five quiet
  // minutes), so the people you message see it (platform/personaPresence.js).
  usePersonaHeartbeat({ verseType, verseId });
  const openNotice = useCallback((shown) => {
    dismissNotice();
    if (!shown) return;
    if (shown.kind === "dm") {
      emitIntent({ type: "OPEN_DM_THREAD", from: "AestheticNoticeIsland", payload: { threadId: shown.threadId, label: shown.name, verseType, verseId } });
      return;
    }
    if (shown.item?.id) {
      void axios.post("/verses/activity/read", { verseType, verseId, ids: [shown.item.id] })
        .then(() => refreshNotices())
        .catch(() => {});
    }
    openActivityTarget(shown.item, { emitIntent, verseType, verseId, onOpenBoardsDetail: openBoardsDetail, from: "AestheticNoticeIsland" });
  }, [dismissNotice, emitIntent, openBoardsDetail, refreshNotices, verseId, verseType]);
  const phase6FullRouteOpen =
    boardsOpen || trackerOpen || settingsOpen || activityOpen || profileStackOpen;

  // While Post Focus OR the Composer OR a Messages detail OR a Phase 6 full
  // route is mounted we hide the bottom tab bar so the route owns the
  // viewport. The tab bar still hides on keyboard rise as before.
  const tabBarHidden = keyboardOpen || postFocusOpen || composerOpen || messagesDetailOpen || phase6FullRouteOpen;

  // At a root tab there is no internal page to close. Higher layers register
  // their own dismiss action; the topbar Exit continues through the runtime.
  useDismissLayer(!postFocusOpen && !composerOpen && !messagesDetailOpen && !phase6FullRouteOpen,
    () => { escapeTopModal(); }, true);

  // Release 2.2.17 (owner item 18): a full route (Tracker, Boards, Settings, Activity, someone's profile) is a page
  // with somewhere to go back to. It had no place on the native back stack, so the edge swipe never started there,
  // and Android Back went one history step, which from Activity (opened like a tab, replacing its entry) landed on
  // the feed. Back and the edge swipe now do exactly what the page's own back arrow does.
  const popPage = useCallback(() => {
    if (pageStack.length <= 1) {
      setPageStack([]);
      if (routeState?.phoneProfileStack) closeProfileStack();
      return;
    }
    setPageStack((pages) => pages.slice(0, -1));
  }, [closeProfileStack, pageStack.length, routeState?.phoneProfileStack]);
  const openConnections = useCallback((subAccId, tab = "followers", title = "") => {
    if (!subAccId) return;
    setPageStack((pages) => [...pages, { kind: "connections", key: `connections:${subAccId}:${tab}:${Date.now()}`, subAccId, tab, title }]);
  }, []);
  const openProfileFromList = useCallback((subAccId) => {
    if (!subAccId) return;
    emitIntent({ type: "OPEN_USER_OVERLAY", from: "AestheticPhoneConnections", payload: { subAccId, verseType: verseName } });
  }, [emitIntent, verseName]);

  const closeFullRoute = useCallback(() => {
    if (profileStackOpen) popPage();
    else if (activityOpen) closeActivity();
    else closeYouScreen();
  }, [activityOpen, closeActivity, closeYouScreen, popPage, profileStackOpen]);
  // Release 2.2.18 (owner item 13): Back and each page's back arrow slide the page away as a finished swipe does.
  const slideCloseFullRoute = useCallback(() => slideAestheticBack(closeFullRoute, contentRef.current), [closeFullRoute]);
  const slideCloseActivity = useCallback(() => slideAestheticBack(closeActivity, contentRef.current), [closeActivity]);
  const slideClosePage = useCallback(() => slideAestheticBack(popPage, contentRef.current), [popPage]);
  const slideCloseYouScreen = useCallback(() => slideAestheticBack(closeYouScreen, contentRef.current), [closeYouScreen]);
  useDismissLayer(phase6FullRouteOpen && !postFocusOpen && !composerOpen && !messagesDetailOpen, slideCloseFullRoute);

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
        hiddenFromInteraction={postFocusOpen || composerOpen || messagesDetailOpen || phase6FullRouteOpen}
      />

      <main
        ref={contentRef}
        className="av-phone-content"
        data-role="phone-content"
        data-tab={renderedTab}
        data-post-focus-open={postFocusOpen ? "true" : "false"}
        data-composer-open={composerOpen ? "true" : "false"}
        aria-hidden={postFocusOpen || composerOpen || messagesDetailOpen || phase6FullRouteOpen ? "true" : undefined}
        inert={postFocusOpen || composerOpen || messagesDetailOpen || phase6FullRouteOpen ? true : undefined}
      >
        <div
          key={renderedTab}
          className="av-phone-routePane"
          data-role="phone-tab-pane"
          data-tab={renderedTab}
          onAnimationEnd={finishRouteMotion}
        >
          {renderBody()}
        </div>
      </main>

      {activityOpen ? (
        <AestheticPhoneActivity
          onClose={slideCloseActivity}
          onOpenBoardsDetail={openBoardsDetail}
          onUnreadChanged={bumpActivityUnread}
        />
      ) : null}

      {postFocusOpen ? (
        <AestheticPhonePostFocus
          key={focusPostId}
          postId={focusPostId}
          verseType={routeState?.postFocus?.verseType || verseName}
          initialPost={routeState?.postFocus?.post || null}
          arrival={postFocusArrival}
        />
      ) : null}

      {pageStack.map((page, index) => {
        const top = index === pageStack.length - 1;
        const under = top ? {} : { inert: true, "aria-hidden": "true" };
        if (page.kind === "connections") {
          return (
            <div key={page.key} className="av-phone-pageStack" data-role="phone-page-connections" {...under}>
              <AestheticPhoneConnections
                subAccId={page.subAccId}
                initialTab={page.tab}
                title={page.title}
                onClose={slideClosePage}
                onOpenProfile={openProfileFromList}
              />
            </div>
          );
        }
        return (
          <div key={page.key} className="av-phone-fullroute av-phone-fullroute--profile" data-role="phone-profile-fullroute" {...under}>
            <AestheticPhoneProfile
              subAccId={page.subAccId}
              mode="other"
              initialTab={page.tab}
              onClose={slideClosePage}
              onOpenBoardsDetail={openBoardsDetail}
              onOpenConnections={openConnections}
            />
          </div>
        );
      })}

      {boardsOpen ? (
        <AestheticPhoneBoards
          onClose={slideCloseYouScreen}
          initialBoardId={routeState?.phoneBoardDetailId || null}
          readOnly={routeState?.phoneBoardReadOnly === true}
          ownerSubAccId={routeState?.phoneBoardOwnerSubAccId || null}
        />
      ) : null}

      {trackerOpen ? <AestheticPhoneTracker onClose={slideCloseYouScreen} /> : null}

      {settingsOpen ? (
        <AestheticPhoneSettings
          onClose={slideCloseYouScreen}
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
        badges={{ messages: dmUnread }}
      />

      <AestheticNoticeIsland
        notice={composerOpen ? null : notices.notice}
        onOpen={openNotice}
        onDismiss={dismissNotice}
      />
    </div>
  );
}
