import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../axios.jsx";

function normalizeUsername(value) {
  return String(value || "").replace(/^@/, "").trim();
}

function getActiveMentionQuery(text, caretIndex) {
  const source = String(text || "");
  const caret = Number.isFinite(Number(caretIndex)) ? Number(caretIndex) : source.length;
  const left = source.slice(0, caret);
  const atIndex = left.lastIndexOf("@");
  if (atIndex < 0) return null;

  const before = left.slice(0, atIndex);
  if (before.length > 0 && /[^\s([{"']/u.test(before.slice(-1))) {
    return null;
  }

  const token = left.slice(atIndex + 1);
  if (!token || /\s/.test(token)) return null;

  return {
    query: token,
    start: atIndex,
    end: caret,
  };
}

export default function useMentions({ value, onChange, enabled = true }) {
  const [queryState, setQueryState] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [contacts, setContacts] = useState([]);
  const contactsLoadedRef = useRef(false);
  const contactsPromiseRef = useRef(null);
  const inputRef = useRef(null);

  const close = useCallback(() => {
    setQueryState(null);
    setSuggestions([]);
    setLoading(false);
    setActiveIndex(0);
  }, []);

  const ensureContacts = useCallback(async () => {
    if (!enabled) return [];
    if (contactsLoadedRef.current) return contacts;

    if (contactsPromiseRef.current) {
      return contactsPromiseRef.current;
    }

    contactsPromiseRef.current = (async () => {
      try {
        const response = await axios.get("/rora/main/messages/contacts", {
          params: { q: "" },
        });
        const rows = Array.isArray(response?.data?.contacts) ? response.data.contacts : [];
        const normalized = rows
          .map((row) => {
            const username = normalizeUsername(row?.username || "");
            if (!username) return null;
            return {
              id: Number(row?.id || 0) || username,
              username,
              usernameLower: username.toLowerCase(),
              displayName: String(row?.name || row?.displayName || username),
              displayNameLower: String(row?.name || row?.displayName || username).toLowerCase(),
              pfp: String(row?.pfp || row?.profilePicture || ""),
            };
          })
          .filter(Boolean);
        setContacts(normalized);
        contactsLoadedRef.current = true;
        return normalized;
      } catch {
        setContacts([]);
        contactsLoadedRef.current = true;
        return [];
      } finally {
        contactsPromiseRef.current = null;
      }
    })();

    return contactsPromiseRef.current;
  }, [contacts, enabled]);

  const searchMention = useCallback(async (rawQuery) => {
    const query = normalizeUsername(rawQuery).toLowerCase();
    if (!enabled || query.length === 0) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const source = await ensureContacts();
      const filtered = (Array.isArray(source) ? source : [])
        .filter((row) => (
          row.usernameLower.startsWith(query)
          || row.displayNameLower.startsWith(query)
        ))
        .slice(0, 8)
        .map((row) => ({
          id: row.id,
          username: row.username,
          displayName: row.displayName,
          pfp: row.pfp,
        }));
      setSuggestions(filtered);
      setActiveIndex(0);
    } finally {
      setLoading(false);
    }
  }, [enabled, ensureContacts]);

  useEffect(() => {
    if (!queryState?.query) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      void searchMention(queryState.query);
    }, 150);

    return () => clearTimeout(timer);
  }, [queryState?.query, searchMention]);

  const handleTextInput = useCallback((nextValue, caretIndex) => {
    onChange(nextValue);
    if (!enabled) {
      close();
      return;
    }

    const mention = getActiveMentionQuery(nextValue, caretIndex);
    if (!mention) {
      close();
      return;
    }

    setQueryState(mention);
  }, [close, enabled, onChange]);

  const applySuggestion = useCallback((suggestion) => {
    if (!suggestion || !queryState) return;

    const username = normalizeUsername(suggestion.username);
    const current = String(value || "");
    const replacement = `@${username} `;
    const next = `${current.slice(0, queryState.start)}${replacement}${current.slice(queryState.end)}`;
    onChange(next);

    const nextCaret = queryState.start + replacement.length;
    requestAnimationFrame(() => {
      const node = inputRef.current;
      if (node && typeof node.setSelectionRange === "function") {
        node.focus();
        node.setSelectionRange(nextCaret, nextCaret);
      }
    });

    close();
  }, [close, onChange, queryState, value]);

  const onKeyDown = useCallback((event) => {
    if (!queryState || suggestions.length === 0) return false;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
      return true;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      return true;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      applySuggestion(suggestions[activeIndex] || suggestions[0]);
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return true;
    }
    return false;
  }, [activeIndex, applySuggestion, close, queryState, suggestions]);

  const isOpen = useMemo(() => {
    return Boolean(enabled && queryState?.query && (loading || suggestions.length > 0 || queryState.query.length > 0));
  }, [enabled, loading, queryState, suggestions.length]);

  return {
    inputRef,
    suggestions,
    loading,
    isOpen,
    activeIndex,
    setActiveIndex,
    handleTextInput,
    applySuggestion,
    onKeyDown,
    close,
  };
}
