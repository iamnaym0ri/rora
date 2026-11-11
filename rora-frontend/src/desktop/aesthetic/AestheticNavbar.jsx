// Desktop presentation of src/blocks/features/navBarBlock.jsx.
// Based on current main 99026d7c2; only the saved large-screen presentation
// is applied. The shared implementation and phone bundle remain untouched.
import React, { useEffect, useMemo, useRef, useState, useCallback, useId } from "react";
import CardContain from "../../MainComponents/CardContain.jsx";
import { useAuth } from "../../useAuth.js";
import { useVerse, useVerseRuntime, useVerseBehavior } from "../../verseContext.js";
import axios from "../../axios.jsx";
import * as Icons from "../../assets/svg.jsx";
import { Home } from "lucide-react";
import { normalizeAvatarSource } from "../../main/utils/profileDefaults.js";
import "../../verse.css";

export default function NavbarBlock({ ui = {}, slots = null }) {
  const searchResultsId = useId();
  const { emitIntent, verseName, userSubAccount, verseSettings, routeState, isAestheticTablet, tabletSection } = useVerse();
  const runtime = useVerseRuntime();
  const { user: authUser } = useAuth();
  // PHASE 10B-A2 Task 3 — declared community/conversation posture.
  // Surfaces a `data-conversation-posture` attribute on the navbar
  // root so CSS / chrome decisions (chat icon emphasis, drawer
  // placement) can adapt to the verse's posture without forking
  // per archetype.
  const conversationPosture = useVerseBehavior("community.conversationPosture");
  const verseType =
    ui.userSearch?.verseType ||
    ui.verseType ||
    runtime.verseType ||
    userSubAccount?.versetype ||
    verseName ||
    "aesthetics";
  const verseId = runtime.verseId;

  const title = ui.title ?? verseName ?? "Verse";
  const titlePlacement = ui.titlePlacement === "center" ? "center" : "left";

  const legacyLeftItems = useMemo(
    () => (Array.isArray(ui.leftItems) ? ui.leftItems : []),
    [ui.leftItems]
  );
  const legacyRightItems = useMemo(
    () => (Array.isArray(ui.rightItems) ? ui.rightItems : []),
    [ui.rightItems]
  );
  const typedSlots = useMemo(() => {
    const source = slots && typeof slots === "object" ? slots : ui.slots;
    if (source && typeof source === "object") {
      return {
        left: Array.isArray(source.left) ? source.left : [],
        center: Array.isArray(source.center) ? source.center : [],
        right: Array.isArray(source.right) ? source.right : [],
      };
    }
    return null;
  }, [slots, ui.slots]);
  const mode = String(ui.mode || "horizontal").toLowerCase(); // "horizontal" | "vertical"
  const unifiedAestheticSearch =
    ["aesthetic", "aesthetics"].includes(String(verseType || "").trim().toLowerCase())
    && mode !== "vertical";
  const isSettingsVerticalNav = mode === "vertical" && ui.activeFrom === "settings.section";

  // AESTHETIC DESKTOP/TABLET refinement (2026-10-09). The phone topbar reads
  // "✦ Aesthetic" over the active section ("Feed", "Explore", …). The
  // large-screen navbar mirrors that hierarchy: the verse identity moves to
  // the eyebrow and the title names the surface the user is looking at. This
  // branch is gated on the SAME Aesthetic-only flag as the unified search AND
  // on the large-screen marker, so every other verse keeps its title exactly
  // as before, the phone never renders this block at all, and a phone held in
  // landscape (tablet branch, no marker) keeps R2's navbar.
  const aestheticLargeNav = unifiedAestheticSearch;
  const aestheticSectionLabel = useMemo(() => {
    if (!aestheticLargeNav) return null;
    const explicit = String(ui.sectionLabel || "").trim();
    if (explicit) return explicit;
    if (isAestheticTablet && tabletSection) {
      const tabletLabels = {
        feed: "Feed",
        explore: "Explore",
        messages: "Messages",
        board: "Boards",
        profile: "You",
        viewProfile: "Profile",
        viewBoard: "Board",
      };
      if (tabletLabels[tabletSection]) return tabletLabels[tabletSection];
    }
    const center = String(routeState?.regionOverride?.center?.type || "");
    if (center === "explore" || center === "aestheticExplore") return "Explore";
    if (center === "postFocus" || center === "seedAssetFocus") return "Post";
    if (center === "aestheticProfileExpanded" || center === "aestheticProfile") return "Profile";
    if (center === "dmEmpty" || routeState?.chatMode === "dm") return "Messages";
    if (center === "chat") {
      const roomLabel = String(routeState?.activeRoomLabel || routeState?.activeRoom?.name || "").trim();
      const roomKey = String(routeState?.activeRoomKey || "").trim();
      // `__pm__` is the private-messages sentinel key, never a room name.
      const resolved = roomLabel || (roomKey && !/^_+pm_+$/i.test(roomKey) ? roomKey : "");
      return resolved || "Room";
    }
    const raw = String(ui.title || "").trim();
    if (!raw || /verse/i.test(raw)) return "Feed";
    return raw;
  }, [aestheticLargeNav, isAestheticTablet, routeState?.activeRoom?.name, routeState?.activeRoomKey, routeState?.activeRoomLabel, routeState?.chatMode, routeState?.regionOverride?.center?.type, tabletSection, ui.sectionLabel, ui.title]);


  const activeId =
    ui.activeId ??
    (ui.activeFrom === "settings.section" ? routeState?.settings?.section : null);

  const navbarTriggerPfp = useMemo(() => {
    const raw =
      verseSettings?.profile?.pfp ||
      authUser?.pfp ||
      userSubAccount?.profiledata?.pfp ||
      userSubAccount?.profileData?.pfp ||
      userSubAccount?.profile?.pfp ||
      "";
    return normalizeAvatarSource(raw);
  }, [
    authUser?.pfp,
    userSubAccount?.profile?.pfp,
    userSubAccount?.profileData?.pfp,
    userSubAccount?.profiledata?.pfp,
    verseSettings?.profile?.pfp,
  ]);

  const searchCfg = ui.userSearch || {};
  const searchEnabled = searchCfg.enabled ?? true;
  const searchPlaceholder =
    searchCfg.placeholder || ui.searchPlaceholder || "Search users…";
  const resolvedSearchPlaceholder = unifiedAestheticSearch
    ? "search @users or aesthetics"
    : searchPlaceholder;
  const searchLimit = Number.isFinite(searchCfg.limit) ? searchCfg.limit : 8;
  const debounceMs =
    Number.isFinite(searchCfg.debounceMs) ? searchCfg.debounceMs : 200;
  const userHistoryKey = `rora:${verseType}:user-search-history`;
  const legacyTabletHistoryKey = `rora:${verseType}:tablet:user-history`;

  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [contentHistory, setContentHistory] = useState([]);
  const [userHistory, setUserHistory] = useState([]);
  const [searchError, setSearchError] = useState("");
  const searchMode = unifiedAestheticSearch && q.trim().startsWith("@") ? "user" : "content";
  const userQuery = searchMode === "user" ? q.trim().slice(1).trim() : "";
  const contentQuery = searchMode === "content" ? q.trim() : "";

  // unread activity count
  const [unread, setUnread] = useState(0);

  const tRef = useRef(null);
  const wrapRef = useRef(null);

  const handle = (intent, payload = {}, meta = {}) => {
    if (!intent) return;
    emitIntent({ type: intent, from: "NavbarBlock", payload, meta });
  };

  const readUserHistory = useCallback(() => {
    if (!unifiedAestheticSearch) return [];
    try {
      const stored = window.localStorage.getItem(userHistoryKey)
        || window.localStorage.getItem(legacyTabletHistoryKey)
        || "[]";
      const raw = JSON.parse(stored);
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }, [legacyTabletHistoryKey, unifiedAestheticSearch, userHistoryKey]);

  const writeUserHistory = useCallback((entries) => {
    if (!unifiedAestheticSearch) return;
    try {
      window.localStorage.setItem(userHistoryKey, JSON.stringify(entries));
    } catch {
      // ignore storage failures
    }
  }, [unifiedAestheticSearch, userHistoryKey]);

  const storeUserHistoryEntry = useCallback((user) => {
    if (!unifiedAestheticSearch || !user?.id) return;
    const entry = {
      id: String(user.id),
      subAccId: String(user.id),
      username: String(user.profiledata?.username || user.username || "user"),
      displayName: String(user.profiledata?.name || user.profiledata?.displayName || user.displayName || user.username || "User"),
      pfp: user.profiledata?.pfp || user.pfp || "",
      lastUsedAt: new Date().toISOString(),
    };
    const next = [
      entry,
      ...readUserHistory().filter((row) => String(row?.subAccId || row?.id || "") !== entry.subAccId),
    ].slice(0, 12);
    setUserHistory(next);
    writeUserHistory(next);
  }, [readUserHistory, unifiedAestheticSearch, writeUserHistory]);

  const runAestheticSearch = useCallback(async (queryText) => {
    const query = String(queryText || "").trim();
    if (!query) return;

    try {
      const res = await axios.post("/verses/search/submit", {
        verseType,
        verseId,
        query,
      });

      const seed = {
        kind: "search",
        title: query,
        seedId: res.data?.searchId || null,
        seedText: res.data?.seedText || query,
        seedTags: Array.isArray(res.data?.seedTags) ? res.data.seedTags : [],
        seedVec: res.data?.seedVec || null,
      };
      handle(isAestheticTablet ? "OPEN_AESTHETIC_TABLET_FEED_SEED" : "SET_FEED_SEED", { seed });
      setContentHistory((prev) => [
        {
          id: res.data?.searchId || `local-${Date.now()}`,
          kind: "content",
          query,
          queryText: query,
          seedText: res.data?.seedText || query,
          seedTags: Array.isArray(res.data?.seedTags) ? res.data.seedTags : [],
          createdAt: new Date().toISOString(),
          lastUsedAt: new Date().toISOString(),
          useCount: 1,
        },
        ...prev.filter((item) => String(item?.query || item?.queryText || "").toLowerCase() !== query.toLowerCase()),
      ].slice(0, 24));
      setOpen(false);
      setQ("");
      setSearchError("");
    } catch (e) {
      setSearchError(e?.response?.data?.error || "Aesthetic search is unavailable right now.");
      setOpen(true);
    }
  }, [handle, isAestheticTablet, verseId, verseType]);

  const pickContentHistory = useCallback(async (item) => {
    if (!item) return;
    if (
      (typeof item.seedText === "string" && item.seedText.trim()) ||
      (Array.isArray(item.seedTags) && item.seedTags.length)
    ) {
      const seed = {
        kind: "search",
        title: item.query || item.queryText || "Search",
        seedId: item.id || null,
        seedText: item.seedText || item.query || "",
        seedTags: Array.isArray(item.seedTags) ? item.seedTags : [],
        seedVec: item.seedVec || null,
      };
      handle(isAestheticTablet ? "OPEN_AESTHETIC_TABLET_FEED_SEED" : "SET_FEED_SEED", { seed });
      setOpen(false);
      setQ("");
      return;
    }

    await runAestheticSearch(item.query || item.queryText || "");
  }, [handle, isAestheticTablet, runAestheticSearch]);

  const titleAsHome = ui.titleAsHome !== false;
  const titleIntent = ui.titleIntent || "OPEN_HOME";
  const titlePayload = ui.titlePayload || {};

  const onTitleClick = () => {
    if (!titleAsHome) return;
    handle(titleIntent, titlePayload, { itemId: "title" });
  };

  const pickUser = (u) => {
    setOpen(false);
    setQ("");
    setResults([]);
    if (unifiedAestheticSearch) storeUserHistoryEntry(u);
    handle("OPEN_USER_OVERLAY", { subAccId: u.id, verseType });
  };

  // close search dropdown on outside click
  useEffect(() => {
    const onDown = (e) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onCloseTabletUi = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("rora:aesthetic-tablet-close-ui", onCloseTabletUi);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("rora:aesthetic-tablet-close-ui", onCloseTabletUi);
    };
  }, []);

  // fetch unread activity count (light polling)
  useEffect(() => {
    let alive = true;

    async function fetchUnreadOnce() {
      try {
        const res = await axios.get("/verses/activity/unread-count", {
          params: { verseType, verseId },
        });
        const n = Number(res.data?.unread || 0);
        if (alive) setUnread(Number.isFinite(n) ? n : 0);
      } catch {
        // ignore badge fetch failures
      }
    }

    fetchUnreadOnce();
    const iv = setInterval(fetchUnreadOnce, 12000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [verseId, verseType]);

  // if user search disabled, clear query + dropdown
  useEffect(() => {
    if (!searchEnabled) {
      setQ("");
      setResults([]);
      setOpen(false);
    }
  }, [searchEnabled]);

  // clear when mode switches so vertical search and user search don't bleed into each other
  useEffect(() => {
    setQ("");
    setResults([]);
    setOpen(false);
  }, [mode]);

  useEffect(() => {
    if (!unifiedAestheticSearch) {
      setContentHistory([]);
      setUserHistory([]);
      return;
    }

    setUserHistory(readUserHistory());
    let alive = true;

    (async () => {
      try {
        const res = await axios.get("/verses/search/history", {
          params: { verseType, verseId, limit: 24 },
        });
        if (!alive) return;
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        setContentHistory(items.map((row) => ({
          id: row.id,
          kind: "content",
          query: row.query ?? row.query_text ?? "",
          queryText: row.query ?? row.query_text ?? "",
          seedText: row.seedText ?? row.meta?.seedText ?? "",
          seedTags: row.seedTags ?? row.meta?.seedTags ?? [],
          createdAt: row.createdAt ?? row.created_at ?? null,
          lastUsedAt: row.lastUsedAt ?? row.last_used_at ?? row.createdAt ?? row.created_at ?? null,
          useCount: row.useCount ?? row.use_count ?? 0,
        })));
      } catch {
        if (alive) setContentHistory([]);
      }
    })();

    return () => {
      alive = false;
    };
  }, [readUserHistory, unifiedAestheticSearch, verseId, verseType]);

  // user search (horizontal mode only)
  useEffect(() => {
    if (!searchEnabled) return;
    if (mode === "vertical") return;

    if (unifiedAestheticSearch && searchMode !== "user") {
      setResults([]);
      setLoading(false);
      return;
    }

    const query = unifiedAestheticSearch ? userQuery : q.trim();

    if (!query) {
      setResults([]);
      if (!unifiedAestheticSearch) setOpen(false);
      return;
    }

    if (tRef.current) clearTimeout(tRef.current);

    tRef.current = setTimeout(async () => {
      try {
        setLoading(true);
        const res = await axios.get("/verses/users/search", {
          params: { verseType, verseId, q: query, limit: searchLimit },
        });

        const users = Array.isArray(res.data?.users) ? res.data.users : [];
        setResults(users);
        setOpen(true);
      } catch (e) {
        setSearchError(e?.response?.data?.error || "User search is unavailable right now.");
        setResults([]);
        setOpen(unifiedAestheticSearch);
      } finally {
        setLoading(false);
      }
    }, debounceMs);

    return () => {
      if (tRef.current) clearTimeout(tRef.current);
    };
  }, [q, verseType, verseId, mode, searchEnabled, searchLimit, debounceMs, unifiedAestheticSearch, searchMode, userQuery]);

  const isActivityItem = (it) =>
    it?.intent === "OPEN_ACTIVITY_OVERLAY" || it?.id === "activity";

  const verticalItems = useMemo(() => {
    const base = Array.isArray(ui.verticalItems)
      ? [...ui.verticalItems]
      : [...legacyLeftItems, ...legacyRightItems];

    if (!isSettingsVerticalNav) return base;

    const sectionFor = (item) =>
      String(item?.payload?.section || item?.payload?.sectionId || "")
        .trim()
        .toLowerCase();

    const ensureSectionItem = (items, sectionId, label, iconKey, afterSectionCandidates = []) => {
      const hasItem = items.some((it) => sectionFor(it) === sectionId);
      if (hasItem) return items;

      const nextItem = {
        id: `settings-${sectionId}`,
        label,
        iconKey,
        intent: "OPEN_VERSE_SETTINGS_SECTION",
        payload: { section: sectionId },
      };

      let insertAfter = -1;
      for (const afterId of afterSectionCandidates) {
        const idx = items.findIndex((it) => sectionFor(it) === afterId);
        if (idx >= 0) {
          insertAfter = idx;
          break;
        }
      }

      if (insertAfter >= 0) {
        return [
          ...items.slice(0, insertAfter + 1),
          nextItem,
          ...items.slice(insertAfter + 1),
        ];
      }

      const firstSectionIdx = items.findIndex((it) => sectionFor(it));
      if (firstSectionIdx >= 0) {
        return [
          ...items.slice(0, firstSectionIdx + 1),
          nextItem,
          ...items.slice(firstSectionIdx + 1),
        ];
      }

      return [...items, nextItem];
    };

    let next = base;
    next = ensureSectionItem(next, "profile", "Profile", "UserI", ["general"]);
    next = ensureSectionItem(next, "tracker", "Tracker", "SparklesI", ["discovery", "profile", "general"]);
    return next;
  }, [isSettingsVerticalNav, legacyLeftItems, legacyRightItems, ui.verticalItems]);

  const filteredRightItems = useMemo(
    () =>
      isAestheticTablet
        ? legacyRightItems.filter((item) => item?.icon !== "profile" && item?.id !== "profile")
        : legacyRightItems,
    [isAestheticTablet, legacyRightItems]
  );

  const filteredContentHistory = useMemo(() => {
    if (!unifiedAestheticSearch) return [];
    const needle = contentQuery.trim().toLowerCase();
    if (!needle) return contentHistory;
    return contentHistory.filter((item) =>
      String(item?.query || item?.queryText || "").toLowerCase().includes(needle)
    );
  }, [contentHistory, contentQuery, unifiedAestheticSearch]);

  const visibleUserHistory = useMemo(() => {
    if (!unifiedAestheticSearch) return [];
    if (!userQuery) return userHistory.slice(0, 5);
    const needle = userQuery.toLowerCase();
    return userHistory
      .filter((item) => {
        const username = String(item?.username || "").toLowerCase();
        const displayName = String(item?.displayName || "").toLowerCase();
        return username.includes(needle) || displayName.includes(needle);
      })
      .slice(0, 5);
  }, [unifiedAestheticSearch, userHistory, userQuery]);

  const renderBtn = (it) => {
    const IconComp = Icons[it.iconKey] || (it.iconKey === 'Home' ? Home : null);
    const showDot = isActivityItem(it) && unread > 0;

    const iconProfile =
      it.icon === "profile" ? (
        <CardContain
          dataType="image"
          shape="circle"
          dimensions={aestheticLargeNav ? "40px" : "3.7rem"}
          classN="button-style"
          margin={aestheticLargeNav ? "0" : "0 10px 0 0"}
          upData={true}
          content={navbarTriggerPfp}
        />
      ) : null;

    const iconNode = IconComp ? <IconComp /> : null;

    const onClick = (e) => {
      if (isActivityItem(it)) {
        const r = e.currentTarget.getBoundingClientRect();
        handle(
          it.intent,
          {
            ...(it.payload || {}),
            anchorRect: { x: r.left, y: r.top, w: r.width, h: r.height },
            verseType,
          },
          { itemId: it.id }
        );
        setUnread(0);
        return;
      }

      handle(it.intent, it.payload || {}, { itemId: it.id });
    };

    const iconOnly = !!it.icon && !it.label && it.icon !== "profile";

    if (iconOnly) {
      return (
        <button
          key={it.id}
          type="button"
          className={`v-nav-btn v-nav-iconOnly ${
            it.variant ? `is-${it.variant}` : ""
          }`}
          onClick={onClick}
          disabled={!!it.disabled}
          aria-label={it.ariaLabel || it.id}
          title={it.label || it.id}
        >
          <span className="v-nav-ic" aria-hidden="true">
            {iconNode}
          </span>
          {showDot ? <span className="v-nav-dot" /> : null}
        </button>
      );
    }

    if (iconProfile) {
      return (
        <button key={it.id} type="button" className="v-nav-ic v-nav-profile"
          aria-label="Open profile" title="open profile" onClick={onClick} disabled={!!it.disabled}>
          {iconProfile}
        </button>
      );
    }

    return (
      <button
        key={it.id}
        type="button"
        className={`v-nav-btn ${it.variant ? `is-${it.variant}` : ""}`}
        onClick={onClick}
        disabled={!!it.disabled}
        aria-label={it.ariaLabel || it.label || it.id}
        title={it.label || it.id}
      >
        {iconNode ? (
          <span className="v-nav-ic" aria-hidden="true">
            {iconNode}
          </span>
        ) : null}

        {it.label ? <span className="v-nav-label">{it.label}</span> : null}

        {showDot ? <span className="v-nav-dot" /> : null}

        {typeof it.badge === "number" ? (
          <span className="v-nav-badge">{it.badge}</span>
        ) : null}
      </button>
    );
  };

  const TitleNode = aestheticSectionLabel ? (
    // AESTHETIC DESKTOP/TABLET refinement (2026-10-09) — eyebrow + section
    // title, the same two-line identity the phone topbar renders. The
    // `title` attribute keeps the original verse name so the Home affordance
    // reads the same to assistive tech and tooltips.
    <div className="v-nav-aestheticTitle" data-section={aestheticSectionLabel}>
      <span className="v-nav-eyebrow" aria-hidden="true">✦ Aesthetic</span>
      {titleAsHome ? (
        <button
          type="button"
          className="v-nav-titleText v-nav-titleBtn"
          title={`${title} (Home)`}
          aria-label={`${aestheticSectionLabel} — ${title}, go home`}
          onClick={onTitleClick}
        >
          {aestheticSectionLabel}
        </button>
      ) : (
        <h1 className="v-nav-titleText" title={title}>
          {aestheticSectionLabel}
        </h1>
      )}
    </div>
  ) : titleAsHome ? (
    <button
      type="button"
      className="v-nav-titleText v-nav-titleBtn"
      title={`${title} (Home)`}
      onClick={onTitleClick}
    >
      {title}
    </button>
  ) : (
    <div className="v-nav-titleText" title={title}>
      {title}
    </div>
  );

  const SearchNode = searchEnabled ? (
    <div className="v-nav-searchWrap" ref={wrapRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        const input = event.currentTarget.querySelector('input');
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          input?.focus();
          setOpen(false);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setOpen(true);
          const choices = [...event.currentTarget.querySelectorAll('.v-nav-searchDrop button:not(:disabled)')];
          const index = choices.indexOf(document.activeElement);
          const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? choices.length - 1 : index - 1;
          (choices[next] || input)?.focus();
        }
      }}>
      <input
        className="v-nav-search"
        aria-label={unifiedAestheticSearch ? 'Search users or aesthetics' : 'Search users'}
        aria-controls={open ? searchResultsId : undefined}
        autoComplete="off"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setSearchError("");
          if (unifiedAestheticSearch) setOpen(true);
        }}
        placeholder={resolvedSearchPlaceholder}
        onFocus={() => {
          if (unifiedAestheticSearch) {
            setOpen(true);
            return;
          }
          if (results.length) setOpen(true);
        }}
        onKeyDown={(e) => {
          if (unifiedAestheticSearch && searchMode === "content" && e.key === "Enter") {
            e.preventDefault();
            runAestheticSearch(contentQuery);
          }
        }}
      />

      {open && (
        <div className="v-nav-searchDrop" id={searchResultsId}>
          {unifiedAestheticSearch ? (
            <>
              {searchError ? <div className="v-nav-searchHint is-error">{searchError}</div> : null}
              {searchMode === "user" ? (
                <>
                  {visibleUserHistory.map((u) => (
                    <button
                      key={`hist-${u.subAccId || u.id}`}
                      type="button"
                      className="v-nav-userRow"
                      onClick={() =>
                        pickUser({
                          id: u.subAccId || u.id,
                          profiledata: {
                            username: u.username,
                            name: u.displayName,
                            pfp: u.pfp,
                          },
                        })
                      }
                    >
                      <CardContain
                        dataType="image"
                        shape="circle"
                        dimensions="3.4rem"
                        border="1px solid rgba(255,255,255,.20)"
                        upData={true}
                        content={u.pfp || navbarTriggerPfp}
                      />
                      <div className="v-nav-userMeta">
                        <div className="v-nav-userName">{u.displayName || "User"}</div>
                        <div className="v-nav-userHandle">@{u.username || "user"}</div>
                      </div>
                    </button>
                  ))}

                  {loading && <div className="v-nav-searchHint">Searching…</div>}

                  {!loading &&
                    results.map((u) => {
                      const name =
                        u.profiledata?.name ||
                        u.profiledata?.username ||
                        "User";

                      const pfp = u.profiledata?.pfp;
                      const handleTxt = u.profiledata?.username
                        ? `@${u.profiledata.username}`
                        : "";

                      return (
                        <button
                          key={u.id}
                          type="button"
                          className="v-nav-userRow"
                          onClick={() => pickUser(u)}
                        >
                          <CardContain
                            dataType="image"
                            shape="circle"
                            dimensions="3.4rem"
                            border="1px solid rgba(255,255,255,.20)"
                            upData={true}
                            content={pfp || navbarTriggerPfp}
                          />
                          <div className="v-nav-userMeta">
                            <div className="v-nav-userName">{name}</div>
                            <div className="v-nav-userHandle">{handleTxt}</div>
                          </div>
                        </button>
                      );
                    })}

                  {!loading && results.length === 0 && visibleUserHistory.length === 0 ? (
                    <div className="v-nav-searchHint">No users found.</div>
                  ) : null}
                </>
              ) : (
                <>
                  {!contentQuery && contentHistory.length === 0 && userHistory.length === 0 ? (
                    <div className="v-nav-searchHint">No recent searches yet.</div>
                  ) : null}

                  {!contentQuery && contentHistory.length > 0 ? (
                    <div className="v-nav-searchGroupLabel">Recent aesthetics</div>
                  ) : null}

                  {!contentQuery && contentHistory.slice(0, 5).map((item) => (
                    <button
                      key={`recent-content-${item.id}`}
                      type="button"
                      className="v-nav-searchRow"
                      onClick={() => pickContentHistory(item)}
                    >
                      <span className="v-nav-searchRow__title">{item.query || item.queryText}</span>
                      <span className="v-nav-searchRow__meta">Aesthetic search</span>
                    </button>
                  ))}

                  {!contentQuery && userHistory.length > 0 ? (
                    <div className="v-nav-searchGroupLabel">Recent users</div>
                  ) : null}

                  {!contentQuery && userHistory.slice(0, 5).map((item) => (
                        <button
                          key={`recent-user-${item.subAccId || item.id}`}
                          type="button"
                          className="v-nav-userRow"
                          onClick={() =>
                            pickUser({
                              id: item.subAccId || item.id,
                              profiledata: {
                                username: item.username,
                                name: item.displayName,
                                pfp: item.pfp,
                              },
                            })
                          }
                        >
                          <CardContain
                            dataType="image"
                            shape="circle"
                            dimensions="3.4rem"
                            border="1px solid rgba(255,255,255,.20)"
                            upData={true}
                            content={item.pfp || navbarTriggerPfp}
                          />
                          <div className="v-nav-userMeta">
                            <div className="v-nav-userName">{item.displayName || "User"}</div>
                            <div className="v-nav-userHandle">@{item.username || "user"}</div>
                          </div>
                        </button>
                  ))}

                  {contentQuery ? (
                    <button
                      type="button"
                      className="v-nav-searchRow v-nav-searchRow--cta"
                      onClick={() => runAestheticSearch(contentQuery)}
                    >
                      <span className="v-nav-searchRow__title">Search for "{contentQuery}"</span>
                      <span className="v-nav-searchRow__meta">Open in Feed</span>
                    </button>
                  ) : null}

                  {contentQuery
                    ? filteredContentHistory.slice(0, 5).map((item) => (
                        <button
                          key={`content-${item.id}`}
                          type="button"
                          className="v-nav-searchRow"
                          onClick={() => pickContentHistory(item)}
                        >
                          <span className="v-nav-searchRow__title">{item.query || item.queryText}</span>
                          <span className="v-nav-searchRow__meta">Recent search</span>
                        </button>
                      ))
                    : null}

                  {contentQuery && filteredContentHistory.length === 0 ? (
                    <div className="v-nav-searchHint">Press Enter to search this feed seed.</div>
                  ) : null}
                </>
              )}
            </>
          ) : (
            <>
              {loading && <div className="v-nav-searchHint">Searching…</div>}

              {!loading && results.length === 0 && (
                <div className="v-nav-searchHint">No users found.</div>
              )}

              {!loading &&
                results.map((u) => {
                  const name =
                    u.profiledata?.name ||
                    u.profiledata?.username ||
                    "User";

                  const pfp = u.profiledata?.pfp;
                  const handleTxt = u.profiledata?.username
                    ? `@${u.profiledata.username}`
                    : "";

                  return (
                    <button
                      key={u.id}
                      type="button"
                      className="v-nav-userRow"
                      onClick={() => pickUser(u)}
                    >
                      <CardContain
                        dataType="image"
                        shape="circle"
                        dimensions="3.4rem"
                        border="1px solid rgba(255,255,255,.20)"
                        upData={true}
                        content={pfp || navbarTriggerPfp}
                      />
                      <div className="v-nav-userMeta">
                        <div className="v-nav-userName">{name}</div>
                        <div className="v-nav-userHandle">{handleTxt}</div>
                      </div>
                    </button>
                  );
                })}
            </>
          )}
        </div>
      )}
    </div>
  ) : null;

  const typedItemToButton = useCallback((item, index, side) => {
    if (!item || typeof item !== "object" || !item.type) return null;
    const id = `${side}-${item.type}-${index}`;
    switch (item.type) {
      case "action":
        return {
          id,
          label: item.label || "Action",
          intent: item.intent || "OPEN_HOME",
        };
      case "inbox":
        return {
          id,
          label: item.label || "Inbox",
          intent: item.intent || "OPEN_ACTIVITY_OVERLAY",
        };
      case "settings":
        return {
          id,
          label: item.label || "Settings",
          intent: item.intent || "OPEN_VERSE_SETTINGS",
        };
      case "profile":
        return {
          id,
          icon: "profile",
          intent: item.intent || "OPEN_PROFILE",
        };
      case "exit":
        return {
          id,
          label: item.label || "Exit",
          intent: item.intent || "EXIT_VERSE",
        };
      case "drawer_toggle":
        return {
          id,
          label: item.label || "Menu",
          intent: item.intent || "TOGGLE_VERSE_DRAWER",
        };
      default:
        return null;
    }
  }, []);

  const renderSlot = useCallback((item, index, side) => {
    if (!item || typeof item !== "object") return null;
    if (item.type === "title") {
      return <div key={`${side}-title-${index}`} className="v-nav-slotTitle">{TitleNode}</div>;
    }
    if (item.type === "search") {
      if (unifiedAestheticSearch) return null;
      return <div key={`${side}-search-${index}`} className="v-nav-slotSearch">{SearchNode}</div>;
    }
    const buttonConfig = typedItemToButton(item, index, side);
    return buttonConfig ? renderBtn(buttonConfig) : null;
  }, [SearchNode, TitleNode, renderBtn, typedItemToButton, unifiedAestheticSearch]);

  const slotLeft = typedSlots ? typedSlots.left.map((item, index) => renderSlot(item, index, "left")).filter(Boolean) : null;
  const slotCenter = typedSlots ? typedSlots.center.map((item, index) => renderSlot(item, index, "center")).filter(Boolean) : null;
  const slotRight = typedSlots ? typedSlots.right.map((item, index) => renderSlot(item, index, "right")).filter(Boolean) : null;

  // Vertical nav (used for Settings sidebar)
  if (mode === "vertical") {
    return (
      <div className={`v-navbar v-navbar-vertical${isSettingsVerticalNav ? " is-settings-navigation" : ""}`}>
        <div className="v-nav-vertHeader">
          {titleAsHome ? (
            <button
              type="button"
              className="v-nav-vertTitle v-nav-titleBtn"
              onClick={onTitleClick}
              title={`${title} (Home)`}
            >
              {title}
            </button>
          ) : (
            <div className="v-nav-vertTitle">{title}</div>
          )}

          {ui.subtitle ? (
            <div className="v-nav-vertSubtitle">{ui.subtitle}</div>
          ) : null}

          {ui.search?.enabled ? (
            <input
              className="v-nav-vertSearch"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={ui.search.placeholder || "Search settings…"}
            />
          ) : null}
        </div>

        <div className="v-nav-vertList">
          {verticalItems.map((it) => {
            if (it?.kind === "header") {
              return (
                <div key={it.id || it.label} className="v-nav-groupTitle">
                  {it.label}
                </div>
              );
            }

            const isActive =
              activeId && (it?.payload?.section || it?.payload?.sectionId) === activeId;

            return (
              <div
                key={it.id}
                className={
                  isActive ? "v-nav-vertItem is-active" : "v-nav-vertItem"
                }
              >
                {renderBtn(it)}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Horizontal nav (main verse top bar)
  return (
    <div
      className={`v-navbar title-${titlePlacement}${unifiedAestheticSearch ? " is-aesthetic-unified-search" : ""}`}
      data-conversation-posture={conversationPosture?.posture || undefined}
      data-conversation-surfacing={conversationPosture?.surfacingPolicy || undefined}
    >
      <div className="v-nav-left">
        {typedSlots
          ? slotLeft
          : (
            <>
              {titlePlacement === "left" ? (
                <div className="v-nav-titleWrap">{TitleNode}</div>
              ) : null}
              {!unifiedAestheticSearch ? SearchNode : null}
              {legacyLeftItems.map(renderBtn)}
            </>
          )}
      </div>

      <div className="v-nav-center">
        {unifiedAestheticSearch
            ? SearchNode
            : typedSlots
              ? slotCenter
            : titlePlacement === "center"
              ? <div className="v-nav-titleWrap">{TitleNode}</div>
              : null}
      </div>

      <div className="v-nav-right">
        {typedSlots ? slotRight : filteredRightItems.map(renderBtn)}
      </div>
    </div>
  );
}
