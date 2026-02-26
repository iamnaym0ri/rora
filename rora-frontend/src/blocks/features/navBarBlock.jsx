import React, { useEffect, useMemo, useRef, useState } from "react";
import CardContain from "../../MainComponents/CardContain.jsx";
import { useVerse } from "../../verseContext.js";
import axios from "../../axios.jsx";
import * as Icons from "../../assets/svg.jsx";
import "../../verse.css";

export default function NavbarBlock({ ui = {} }) {
  const { emitIntent, verseName, userSubAccount, routeState } = useVerse();

  const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL;

  const title = ui.title ?? verseName ?? "Verse";
  const titlePlacement = ui.titlePlacement === "center" ? "center" : "left";

  const leftItems = useMemo(
    () => (Array.isArray(ui.leftItems) ? ui.leftItems : []),
    [ui.leftItems]
  );
  const rightItems = useMemo(
    () => (Array.isArray(ui.rightItems) ? ui.rightItems : []),
    [ui.rightItems]
  );

  const mode = String(ui.mode || "horizontal").toLowerCase(); // "horizontal" | "vertical"
  const isSettingsVerticalNav = mode === "vertical" && ui.activeFrom === "settings.section";

  const activeId =
    ui.activeId ??
    (ui.activeFrom === "settings.section" ? routeState?.settings?.section : null);

  const searchCfg = ui.userSearch || {};
  const searchEnabled = searchCfg.enabled ?? true;
  const searchPlaceholder =
    searchCfg.placeholder || ui.searchPlaceholder || "Search users…";
  const searchLimit = Number.isFinite(searchCfg.limit) ? searchCfg.limit : 8;
  const debounceMs =
    Number.isFinite(searchCfg.debounceMs) ? searchCfg.debounceMs : 200;

  const verseType =
    searchCfg.verseType ||
    ui.verseType ||
    userSubAccount?.versetype ||
    verseName ||
    "aesthetics";

  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // unread activity count
  const [unread, setUnread] = useState(0);

  const tRef = useRef(null);
  const wrapRef = useRef(null);

  const handle = (intent, payload = {}, meta = {}) => {
    if (!intent) return;
    emitIntent({ type: intent, from: "NavbarBlock", payload, meta });
  };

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
    handle("OPEN_USER_OVERLAY", { subAccId: u.id, verseType });
  };

  // close search dropdown on outside click
  useEffect(() => {
    const onDown = (e) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // fetch unread activity count (light polling)
  useEffect(() => {
    let alive = true;

    async function fetchUnreadOnce() {
      try {
        const res = await axios.get("/verses/activity/unread-count", {
          params: { verseType },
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
  }, [verseType]);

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

  // user search (horizontal mode only)
  useEffect(() => {
    if (!searchEnabled) return;
    if (mode === "vertical") return;

    const query = q.trim();

    if (!query) {
      setResults([]);
      setOpen(false);
      return;
    }

    if (tRef.current) clearTimeout(tRef.current);

    tRef.current = setTimeout(async () => {
      try {
        setLoading(true);
        const res = await axios.get("/verses/users/search", {
          params: { verseType, q: query, limit: searchLimit },
        });

        const users = Array.isArray(res.data?.users) ? res.data.users : [];
        setResults(users);
        setOpen(true);
      } catch (e) {
        console.error("User search failed:", e);
        setResults([]);
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }, debounceMs);

    return () => {
      if (tRef.current) clearTimeout(tRef.current);
    };
  }, [q, verseType, mode, searchEnabled, searchLimit, debounceMs]);

  const isActivityItem = (it) =>
    it?.intent === "OPEN_ACTIVITY_OVERLAY" || it?.id === "activity";

  const verticalItems = useMemo(() => {
    const base = Array.isArray(ui.verticalItems)
      ? [...ui.verticalItems]
      : [...leftItems, ...rightItems];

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
  }, [isSettingsVerticalNav, leftItems, rightItems, ui.verticalItems]);

  const renderBtn = (it) => {
    const IconComp = it.iconKey && Icons[it.iconKey] ? Icons[it.iconKey] : null;
    const showDot = isActivityItem(it) && unread > 0;

    const iconProfile =
      it.icon === "profile" ? (
        <CardContain
          dataType="image"
          shape="circle"
          dimensions="3.7rem"
          type="button"
          task={() => handle(it.intent, {}, { itemId: it.id })}
          margin="0 10px 0 0"
          upData={true}
          content={userSubAccount?.profiledata?.pfp}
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

    return (
      <>
        {iconProfile ? (
          <span className="v-nav-ic" aria-label={true} title="open profile">
            {iconProfile}
          </span>
        ) : (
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
        )}
      </>
    );
  };

  const TitleNode = titleAsHome ? (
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

  // Vertical nav (used for Settings sidebar)
  if (mode === "vertical") {
    return (
      <div className="v-navbar v-navbar-vertical">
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
    <div className={`v-navbar title-${titlePlacement}`}>
      <div className="v-nav-left">
        {titlePlacement === "left" && (
          <div className="v-nav-titleWrap">{TitleNode}</div>
        )}

        {searchEnabled && (
          <div className="v-nav-searchWrap" ref={wrapRef}>
            <input
              className="v-nav-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder}
              onFocus={() => (results.length ? setOpen(true) : null)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
              }}
            />

            {open && (
              <div className="v-nav-searchDrop">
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
                          upData={!!pfp}
                          content={pfp || DEFAULT_PFP_URL}
                        />
                        <div className="v-nav-userMeta">
                          <div className="v-nav-userName">{name}</div>
                          <div className="v-nav-userHandle">{handleTxt}</div>
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {leftItems.map(renderBtn)}
      </div>

      <div className="v-nav-center">
        {titlePlacement === "center" && (
          <div className="v-nav-titleWrap">{TitleNode}</div>
        )}
      </div>

      <div className="v-nav-right">{rightItems.map(renderBtn)}</div>
    </div>
  );
}
