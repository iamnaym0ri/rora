import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeToThreadTyping } from "../../lib/roraRealtimeAdapter.js";
import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";
import { createTypingSendGate, TYPING_DEFAULT_EXPIRY_MS, TYPING_MAX_EXPIRY_MS, TYPING_SEND_EVERY_MS } from "../lib/typingSignals.js";

// Release 2.2.19q (list 01 item 6): "{name} is typing" in a Main DM.
//
// Sending: `true` at most every 3 s while the draft changes and is not empty;
// `false` on send, when the draft is cleared and on leaving the conversation
// (only after a `true`). POST /rora/main/messages/threads/:id/typing {typing}
// answers 204. Refusals are silent, no toast and no retry (typingSignals.js
// createTypingSendGate): a server without the route (404, no code) turns
// sending off for this session; a thread we are no longer in, or that was
// deleted (404 thread_not_found), stops pings for that thread only.
//
// Showing: `messages.typing` on the thread's own typing topic
// (subscribeToThreadTyping). A person is shown until their `expiresInMs` runs
// out, they send `typing: false`, or their message arrives (`arrived`). Never
// ourselves.
const sendGate = createTypingSendGate();
nativeSessionBoundary.onReset(() => sendGate.resetThreads());

export default function useThreadTyping({ threadId, enabled, selfId, draft, http, now = Date.now }) {
  const [typers, setTypers] = useState([]);
  const typersRef = useRef(new Map());
  const timerRef = useRef(0);
  const sentRef = useRef({ threadId: null, typing: false, at: 0 });
  const key = enabled && threadId ? String(threadId) : "";

  const publish = useCallback(() => {
    window.clearTimeout(timerRef.current);
    const at = now();
    for (const [userId, row] of typersRef.current) if (row.until <= at) typersRef.current.delete(userId);
    const rows = [...typersRef.current.values()].sort((a, b) => a.since - b.since);
    setTypers(rows.map(({ userId, displayName }) => ({ userId, displayName })));
    if (rows.length) {
      const next = Math.min(...rows.map((row) => row.until)) - at;
      timerRef.current = window.setTimeout(publish, Math.max(50, next));
    }
  }, [now]);

  // Who is typing here.
  useEffect(() => {
    typersRef.current = new Map();
    setTypers([]);
    if (!key) return undefined;
    const sub = subscribeToThreadTyping({
      threadId: key,
      onTyping: (data) => {
        const userId = String(data?.userId ?? "");
        if (!userId || userId === String(selfId ?? "")) return;
        if (data.typing === true) {
          const life = Math.min(TYPING_MAX_EXPIRY_MS, Math.max(1000, Number(data.expiresInMs) || TYPING_DEFAULT_EXPIRY_MS));
          const known = typersRef.current.get(userId);
          typersRef.current.set(userId, { userId, displayName: String(data.displayName || known?.displayName || ""),
            since: known?.since ?? now(), until: now() + life });
        } else typersRef.current.delete(userId);
        publish();
      },
      // A reconnect or resume (list 03 A1): a lost "false" never keeps a line up.
      onResync: () => {
        if (!typersRef.current.size) return;
        typersRef.current = new Map();
        publish();
      },
    });
    return () => {
      sub.unsubscribe();
      window.clearTimeout(timerRef.current);
      typersRef.current = new Map();
    };
  }, [key, selfId, publish, now]);

  // Their message arrived: they are no longer typing it.
  const arrived = useCallback((userId) => {
    if (userId == null || !typersRef.current.delete(String(userId))) return;
    publish();
  }, [publish]);

  // Held in a ref: a caller's new client object must not count as leaving.
  const httpRef = useRef(http);
  httpRef.current = http;
  const post = useCallback((target, typing) => {
    const client = httpRef.current;
    if (!client || !target || !sendGate.allows(target)) return;
    void Promise.resolve()
      .then(() => client.post(`/rora/main/messages/threads/${encodeURIComponent(target)}/typing`, { typing }, { roraConnectionCheck: true, timeout: 5000 }))
      .catch((error) => sendGate.refused(target, error));
  }, []);

  const stop = useCallback(() => {
    const sent = sentRef.current;
    if (!sent.typing || !sent.threadId) return;
    post(sent.threadId, false);
    sentRef.current = { threadId: sent.threadId, typing: false, at: 0 };
  }, [post]);

  // The draft changing while not empty says "typing", at most every 3 s; a
  // draft emptied says it stopped.
  const lastDraftRef = useRef({ key, draft });
  useEffect(() => {
    const previous = lastDraftRef.current;
    lastDraftRef.current = { key, draft };
    // Opening a conversation shows its saved draft: that is not typing.
    if (!key || previous.key !== key || previous.draft === draft) return;
    if (!String(draft || "").trim()) { stop(); return; }
    const sent = sentRef.current;
    const at = now();
    if (sent.threadId === key && sent.typing && at - sent.at < TYPING_SEND_EVERY_MS) return;
    post(key, true);
    sentRef.current = { threadId: key, typing: true, at };
  }, [draft, key, post, stop, now]);

  // Leaving the conversation (another one, the list, Messages itself).
  useEffect(() => () => stop(), [key, stop]);

  return { typers, arrived, stopTyping: stop };
}
