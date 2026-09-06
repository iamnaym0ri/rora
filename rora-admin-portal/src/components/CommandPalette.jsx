import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";
import { ALL_ENTRIES } from "../portal/destinations.js";
import { usePortal } from "../portal/PortalContext.jsx";

// R5 — THE COMMAND PALETTE.
//
// One entry point to everything in the portal, opened with Ctrl/Cmd+K and
// fully operable from the keyboard.
//
// THREE KINDS OF RESULT, NEVER MIXED:
//
//   PAGES      the destination index, matched locally. No request, no latency,
//              and no way for a navigation label to leak the existence of
//              something this operator cannot reach — the index is already
//              filtered by their capabilities.
//   RECORDS    users, Verses, systems, a run by exact id, a correlation chain.
//              Server-side, authority-filtered there, bounded per source.
//   OPERATIONS the permitted registry. An operation the viewer may not
//              DISCOVER is absent; one they may inspect but not run is present
//              with the server's availability reason.
//
// WHAT A RESULT CAN DO. Navigate, or copy a permitted identifier. That is the
// whole list. A palette result never executes anything, never sends mail, never
// arms routing, and never runs a preview — a preview can be expensive and this
// fires on keystrokes. Every mutation keeps its own review, capability,
// target/scope, step-up, intent and audit chain, reached by navigating to the
// flow that owns it.
//
// WHAT IS NOT REMEMBERED. No recent-query list, no localStorage, nothing in the
// URL. An operator searching for a user by handle or an account by email is
// conducting an investigation, and a convenience that leaves that in browser
// history or in a shared machine's storage is a leak. The query lives in React
// state for exactly as long as the palette is open, and the result cache is
// cleared whenever the identity or the capability set changes.

const MIN_QUERY = 2;
const DEBOUNCE_MS = 220;

function matchesPage(entry, needle) {
  const haystack = [entry.label, entry.title, entry.description, entry.parentLabel, entry.path]
    .filter(Boolean).join(" ").toLowerCase();
  return haystack.includes(needle);
}

export default function CommandPalette() {
  const navigate = useNavigate();
  const { account, availableActions, hasAnyAction } = usePortal();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [server, setServer] = useState({ records: [], operations: [] });
  const [serverState, setServerState] = useState("idle");
  const [serverError, setServerError] = useState("");
  const [cursor, setCursor] = useState(0);
  const [copied, setCopied] = useState("");
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const restoreFocusRef = useRef(null);
  const requestIdRef = useRef(0);

  // The identity fingerprint. When it changes, anything cached about what this
  // viewer may see is stale and possibly over-permissive.
  const identity = `${account?.id || ""}:${account?.tier || ""}:${(availableActions || []).length}`;
  useEffect(() => {
    setServer({ records: [], operations: [] });
    setServerState("idle");
    setQuery("");
  }, [identity]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setServer({ records: [], operations: [] });
    setServerState("idle");
    setServerError("");
    setCursor(0);
    restoreFocusRef.current?.focus?.();
  }, []);

  useEffect(() => {
    function onKey(event) {
      const isToggle = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      if (isToggle) {
        event.preventDefault();
        setOpen((current) => {
          if (!current) restoreFocusRef.current = document.activeElement;
          return !current;
        });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  // Pages resolve locally and instantly. `ALL_ENTRIES` is the full index, so
  // the capability filter is applied here — the same actions the route's
  // AccessGate checks, never a separate list.
  const pages = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (needle.length < MIN_QUERY) return [];
    // A destination and its first child deliberately share a path — "Health &
    // Systems" IS "/control-plane/systems", and so is its "Systems & Health"
    // sub-view. Two results going to the same URL is noise, and keying them by
    // path produced DUPLICATE REACT KEYS: React then kept a stale row from the
    // previous keystroke, so narrowing a query could leave a result on screen
    // that no longer matched it.
    //
    // The parent wins — it is the canonical name for that URL — and the key is
    // the entry id, which is unique by construction.
    const seenPaths = new Set();
    return ALL_ENTRIES
      .filter((entry) => !entry.actions?.length || hasAnyAction(entry.actions))
      .filter((entry) => matchesPage(entry, needle))
      .filter((entry) => {
        if (seenPaths.has(entry.path)) return false;
        seenPaths.add(entry.path);
        return true;
      })
      .slice(0, 8)
      .map((entry) => ({
        group: "Pages",
        key: `page:${entry.id}`,
        label: entry.label,
        detail: entry.parentLabel ? `${entry.parentLabel} · ${entry.path}` : entry.path,
        to: entry.path,
      }));
  }, [hasAnyAction, query]);

  // The server half, debounced and cancelled. A stale response must never
  // overwrite a newer one: the id check is what stops a slow "us" landing on
  // top of a fast "user:1234".
  useEffect(() => {
    const needle = query.trim();
    if (needle.length < MIN_QUERY) {
      setServer({ records: [], operations: [] });
      setServerState("idle");
      return undefined;
    }

    const id = ++requestIdRef.current;
    setServerState("loading");
    const timer = window.setTimeout(async () => {
      try {
        const payload = await api.get("/search", { query: { q: needle } });
        if (id !== requestIdRef.current) return;
        setServer({ records: payload?.records || [], operations: payload?.operations || [] });
        setServerError("");
        setServerState("done");
      } catch (error) {
        if (id !== requestIdRef.current) return;
        // Recoverable: pages still work, and the operator is told which half
        // failed rather than seeing a silently short list.
        setServerError(error?.message || "Record and operation search is unavailable.");
        setServerState("error");
      }
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [query]);

  const results = useMemo(() => {
    const records = server.records.map((record) => ({
      group: "Records",
      key: `record:${record.kind}:${record.id}`,
      label: record.label,
      detail: record.detail,
      to: record.to,
      copyable: record.copyable,
      badge: record.kind,
    }));
    const operations = server.operations.map((operation) => ({
      group: "Operations",
      key: `operation:${operation.id}`,
      label: operation.label,
      detail: operation.detail,
      to: operation.to,
      copyable: operation.copyable,
      badge: operation.risk,
      // The server's own words for why it is not available. Shown only for
      // operations this viewer may inspect — the server already dropped the
      // ones they may not discover.
      unavailable: operation.availability && operation.availability.state !== "available"
        ? `${operation.availability.state.replaceAll("_", " ")} — ${operation.availability.text || operation.availability.reason}`
        : null,
    }));
    return [...pages, ...records, ...operations];
  }, [pages, server]);

  useEffect(() => { setCursor(0); }, [query, server]);

  async function copyIdentifier(value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      window.setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  }

  function activate(result, { copy = false } = {}) {
    if (copy && result.copyable) {
      copyIdentifier(result.copyable);
      return;
    }
    // Navigation only. Nothing on this surface executes.
    if (result.to) {
      navigate(result.to);
      close();
    }
  }

  function onKeyDown(event) {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((current) => (results.length ? (current + 1) % results.length : 0));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((current) => (results.length ? (current - 1 + results.length) % results.length : 0));
      return;
    }
    if (event.key === "Home") { event.preventDefault(); setCursor(0); return; }
    if (event.key === "End") { event.preventDefault(); setCursor(Math.max(0, results.length - 1)); return; }
    if (event.key === "Enter") {
      event.preventDefault();
      const result = results[cursor];
      // Alt+Enter copies the identifier instead of navigating, so an operator
      // can lift an id into a ticket without leaving the page they are on.
      if (result) activate(result, { copy: event.altKey });
    }
  }

  useEffect(() => {
    if (!open || !listRef.current) return;
    const active = listRef.current.querySelector('[data-active="true"]');
    active?.scrollIntoView({ block: "nearest" });
  }, [cursor, open]);

  if (!open) {
    return (
      <button
        type="button"
        className="command-trigger"
        onClick={() => { restoreFocusRef.current = document.activeElement; setOpen(true); }}
        aria-keyshortcuts="Control+K Meta+K"
      >
        <span className="command-trigger__label">Search</span>
        <kbd className="command-trigger__key">⌘K</kbd>
      </button>
    );
  }

  const grouped = results.reduce((accumulator, result, index) => {
    const bucket = accumulator.find((entry) => entry.group === result.group);
    if (bucket) bucket.items.push({ ...result, index });
    else accumulator.push({ group: result.group, items: [{ ...result, index }] });
    return accumulator;
  }, []);

  const activeId = results[cursor] ? `command-result-${cursor}` : undefined;

  return (
    <div className="command-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) close();
    }}>
      <div className="command-panel" role="dialog" aria-modal="true" aria-label="Search and commands">
        <div className="command-input">
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck="false"
            placeholder="Pages, users (@handle or user:123), Verses, runs, operations…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
          />
          {serverState === "loading" ? <span className="command-input__state">searching…</span> : null}
        </div>

        <div className="command-results" id="command-results" role="listbox" ref={listRef}>
          {query.trim().length < MIN_QUERY ? (
            <p className="command-empty">
              Type at least {MIN_QUERY} characters. <kbd>↑</kbd><kbd>↓</kbd> to move,
              <kbd>Enter</kbd> to open, <kbd>Alt</kbd>+<kbd>Enter</kbd> to copy an id,
              <kbd>Esc</kbd> to close.
            </p>
          ) : null}

          {serverError ? (
            <p className="command-error" role="alert">
              {serverError} Pages below still work.
            </p>
          ) : null}

          {grouped.map((bucket) => (
            <div key={bucket.group} className="command-group">
              <p className="command-group__label" id={`command-group-${bucket.group}`}>{bucket.group}</p>
              {bucket.items.map((result) => (
                <div
                  key={result.key}
                  id={`command-result-${result.index}`}
                  role="option"
                  aria-selected={result.index === cursor}
                  data-active={result.index === cursor}
                  className={`command-result${result.index === cursor ? " is-active" : ""}`}
                  onMouseEnter={() => setCursor(result.index)}
                  onClick={() => activate(result)}
                >
                  <span className="command-result__label">{result.label}</span>
                  {result.badge ? <span className="command-result__badge">{String(result.badge).replaceAll("_", " ")}</span> : null}
                  <span className="command-result__detail">{result.detail}</span>
                  {result.unavailable ? (
                    <span className="command-result__unavailable">{result.unavailable}</span>
                  ) : null}
                  {result.copyable ? (
                    <button
                      type="button"
                      className="command-result__copy"
                      onClick={(event) => { event.stopPropagation(); copyIdentifier(result.copyable); }}
                      aria-label={`Copy identifier ${result.copyable}`}
                      tabIndex={-1}
                    >
                      {copied === result.copyable ? "copied" : "copy id"}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ))}

          {query.trim().length >= MIN_QUERY && !results.length && serverState !== "loading" ? (
            <p className="command-empty">
              Nothing matches “{query.trim()}”.
              {serverState === "error"
                ? " Record and operation search did not answer, so this is not a complete result."
                : " Pages, records and operations were all searched."}
            </p>
          ) : null}
        </div>

        <div className="command-footer">
          <span>Results never run anything. Opening one takes you to the flow that does, with its own confirmation.</span>
        </div>
      </div>
    </div>
  );
}
