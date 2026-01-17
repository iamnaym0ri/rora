import React, { useEffect, useMemo, useRef, useState } from "react";
import CardContain from "../../MainComponents/CardContain.jsx";
import { useVerse } from "../../verseContext.js";
import axios from "../../axios.jsx";
import * as Icons from "../../assets/svg.jsx";
import "../../verse.css";

export default function NavbarBlock({ ui = {} }) {
  const { emitIntent, verseName, userSubAccount } = useVerse();

  const DEFAULT_PFP_URL = import.meta.env.VITE_DEFAULT_PFP_URL;

  const title = ui.title ?? verseName ?? "Verse";
  const titlePlacement = ui.titlePlacement === "center" ? "center" : "left";

  const leftItems = Array.isArray(ui.leftItems) ? ui.leftItems : [];
  const rightItems = Array.isArray(ui.rightItems) ? ui.rightItems : [];

  const handle = (intent, payload = {}, meta = {}) => {
    if (!intent) return;
    emitIntent({ type: intent, from: "NavbarBlock", payload, meta });
  };

  const searchCfg = ui.userSearch || {};
  const searchEnabled = searchCfg.enabled ?? true;
  const searchPlaceholder = searchCfg.placeholder || ui.searchPlaceholder || "Search users…";
  const searchLimit = Number.isFinite(searchCfg.limit) ? searchCfg.limit : 8;
  const debounceMs = Number.isFinite(searchCfg.debounceMs) ? searchCfg.debounceMs : 200;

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

  const tRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => {
    const query = q.trim();

    if (!searchEnabled) return;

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
  }, [q, verseType, searchEnabled, searchLimit, debounceMs]);

  const pickUser = (u) => {
    setOpen(false);
    setQ("");
    setResults([]);
    handle("OPEN_USER_OVERLAY", { subAccId: u.id, verseType });
  };

  const renderBtn = (it) => {
    const IconComp = it.iconKey && Icons[it.iconKey] ? Icons[it.iconKey] : null;

    const iconNode =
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
      ) : IconComp ? (
        <IconComp />
      ) : null;

    return it.icon ? (
      <div key={it.id}>{iconNode}</div>
    ) : (
      <button
        key={it.id}
        type="button"
        className={`v-nav-btn ${it.variant ? `is-${it.variant}` : ""}`}
        onClick={() => handle(it.intent, it.payload || {}, { itemId: it.id })}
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

        {typeof it.badge === "number" ? (
          <span className="v-nav-badge">{it.badge}</span>
        ) : null}
      </button>
    );
  };

  const TitleNode = (
    <div className="v-nav-titleText" title={title}>
      {title}
    </div>
  );

  return (
    <div className={`v-navbar title-${titlePlacement}`}>
      <div className="v-nav-left">
        {titlePlacement === "left" && <div className="v-nav-titleWrap">{TitleNode}</div>}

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
                    
                    const pfp = u.profiledata.pfp 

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
                        <CardContain dataType="image" shape="circle" dimensions="3.4rem" border="1px solid rgba(255,255,255,.20)" upData={pfp ? true : false} content={pfp ? pfp : DEFAULT_PFP_URL} />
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
        {titlePlacement === "center" && <div className="v-nav-titleWrap">{TitleNode}</div>}
      </div>

      <div className="v-nav-right">{rightItems.map(renderBtn)}</div>
    </div>
  );
}
