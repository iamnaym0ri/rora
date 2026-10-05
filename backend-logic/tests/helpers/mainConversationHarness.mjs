// AN OPEN MAIN CONVERSATION, AS THE INSTALLED CLIENT RUNS IT -- a line-for-line
// mirror of the parts of rora-frontend/src/main/messages/MessagesSection.jsx
// (blob 4ef1b6b4: Android 9324bdf2 and b56eb442, iPhone 8d23fc8b and e2a67c00) that decide what
// an open conversation fetches, wired to the REAL shared modules of one
// simulated device (sharedClient.mjs): the realtime adapter and client, the
// echo fold (ownReadEcho.js), the reread coalescing (coalescedRuns.js) and the
// load ordering (threadLoadOrder.js).
//
// MessagesSection is a React component (JSX, 4,949 lines, assets); it cannot be
// imported in node. What it does around those modules is copied here with the
// line numbers it comes from, and nothing else:
//   loadThread                        MessagesSection.jsx 816-934
//   opening load                      1188-1210
//   newest credit / on-screen tests   1259-1269
//   read credit effect                1274-1306   (INSTALLED_GLUE)
//   rereadOpenConversation            1526-1553
//   visibility (stale reread)         1564-1571
//   thread subscription, onUpdate     1604-1700
//   active since poll (on demand)     1396-1414
//   own send + settle (no cursor jump) 2570-2577, 2662-2679
//   a send whose answer is lost        2580-2680 with platform/reliableActions.js
//                                      and reliableSendPolicy.js (sendReliably)
//   mergeById 258-266, buildCursor 283-286, toMainMessage (messageNormalize.js 197-212, text fields)
// React runs effects after the render that follows a state change; here every
// state change schedules one effect pass on the next macrotask, in declaration
// order (the read credit effect, then the visibility effect).
//
// A `glue` other than the installed one replaces only the read credit effect
// and the doorbell classification, for a proposed client change.

export const INSTALLED_GLUE = Object.freeze({ name: "installed" });

function toMainMessage(row) {
  const safe = row && typeof row === "object" ? row : {};
  return {
    id: safe.id,
    threadId: safe.threadId || safe.thread_id,
    senderId: Number(safe.senderId || safe.sender_id),
    body: safe.body || "",
    meta: safe.meta && typeof safe.meta === "object" ? safe.meta : {},
    attachments: Array.isArray(safe.attachments) ? safe.attachments : [],
    createdAt: safe.createdAt || safe.created_at || null,
    editedAt: safe.editedAt || safe.edited_at || null,
    pending: !!safe.pending,
  };
}

function mergeById(rows = []) {
  const map = new Map();
  for (const row of rows) {
    const key = row?.id ?? row?.messageId;
    if (key == null) continue;
    map.set(String(key), row);
  }
  return [...map.values()];
}

function buildCursor(createdAt, id) {
  if (!createdAt || id == null) return null;
  return `${createdAt}|${id}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function openMainConversation(device, { threadId, glue = INSTALLED_GLUE, visible = true } = {}) {
  const { adapter, ownReadEcho, coalescedRuns, threadLoadOrder, cursorUtils } = device.modules;
  const http = device.http;
  const userId = device.userId;
  const log = [];
  const t0 = Date.now();
  const note = (kind, extra = {}) => { const entry = { t: Date.now() - t0, kind, ...extra }; log.push(entry); device.record({ kind: `ui:${kind}`, ...extra }); return entry; };

  // ── State and refs (names as in MessagesSection) ─────────────────────────
  const selectedThreadIdRef = { current: String(threadId) };
  let selectedThreadId = String(threadId);
  let messages = [];
  let pagination = { hasMore: false, nextBefore: null, nextSince: null, limit: 40 };
  const mainSinceCursorRef = { current: null };
  const loadedThreadRef = { current: null };
  let loadedThreadKey = null;
  const readCreditRef = { current: new Map() };
  const ownReadEchoRef = { current: glue.createFold ? glue.createFold(ownReadEcho) : ownReadEcho.createOwnReadEchoFold() };
  const threadLoadOrderRef = { current: threadLoadOrder.createThreadLoadOrder() };
  const sinceAfterOpenRef = { current: new Set() };
  const threadLoadRef = { current: { seq: 0 } };
  const mainConversationVisibleRef = { current: false };
  const staleMainThreadRef = { current: null };
  let loadingThread = false;
  let isHidden = !visible;
  const isPhone = true;
  let phoneThreadOpen = true;
  let realtimeState = "off";

  // React's render/effect cycle: one pass per batch of state changes.
  let effectTimer = null;
  let effectsRunning = 0;
  const lastDeps = { credit: null, visibility: null };
  const commit = () => {
    if (effectTimer) return;
    effectTimer = setImmediate(() => { effectTimer = null; runEffects(); });
  };
  const observers = new Set();
  const setMessages = (updater) => {
    messages = typeof updater === "function" ? updater(messages) : updater;
    for (const observe of observers) observe(messages);
    commit();
  };
  // Own sends whose outcome is not known yet (sendReliably), by optimistic id.
  const pendingSends = new Map();
  const setPagination = (updater) => { pagination = typeof updater === "function" ? updater(pagination) : updater; commit(); };
  const setLoadedThreadKey = (value) => { loadedThreadKey = value; commit(); };
  const setLoadingThread = (value) => { loadingThread = value; commit(); };

  // ── Reread coalescing (1526-1553) ────────────────────────────────────────
  const rereadsRef = { current: coalescedRuns.createCoalescedRuns({ leadingMs: 200 }) };
  let rereadRuns = 0;
  const rereadOpenConversation = (mode, id) => {
    note("reread_requested", { threadId: String(id) });
    return rereadsRef.current(`${userId || ""}:${mode}:${id}`, async () => {
      rereadRuns += 1;
      try {
        if (String(id) !== String(selectedThreadIdRef.current)) return false;
        if (!mainConversationVisibleRef.current) {
          staleMainThreadRef.current = String(id);
          note("reread_deferred_hidden");
          return false;
        }
        await loadThread(id, { silent: true });
        return true;
      } finally { rereadRuns -= 1; }
    }).catch(() => {});
  };
  const rereadOpenConversationRef = { current: rereadOpenConversation };

  // ── loadThread (816-934) ─────────────────────────────────────────────────
  let loadsInFlight = 0;
  async function loadThread(id, { before = null, appendOlder = false, since = null, silent = false } = {}) {
    if (!id) return [];
    const full = !since && !appendOlder;
    const seq = full ? ++threadLoadRef.current.seq : threadLoadRef.current.seq;
    const load = appendOlder ? 0 : threadLoadOrderRef.current.start();
    const kind = appendOlder ? "older" : since ? "since" : "full";
    note("load_start", { load, as: kind, since, before });
    loadsInFlight += 1;
    if (!silent) {
      if (!appendOlder && !since) setLoadingThread(true);
    }
    try {
      const res = await http.get(`/rora/main/messages/threads/${id}`, {
        params: { limit: 40, ...(before ? { before } : {}), ...(since ? { since } : {}) },
      });
      if (String(id) !== String(selectedThreadIdRef.current) || (full && seq !== threadLoadRef.current.seq)) {
        note("load_dropped", { load, as: kind });
        return [];
      }
      const nextMessages = (res.data?.messages || []).map(toMainMessage);
      if (!since && !appendOlder) {
        loadedThreadRef.current = String(id);
        setLoadedThreadKey(String(id));
      }
      const owedSince = full && sinceAfterOpenRef.current.delete(String(id));
      if (since) threadLoadOrderRef.current.added(load, nextMessages.map((row) => row.id));
      // Proposed (sendFix "operation-key"), not installed: a pending row whose
      // operation the server already shows is dropped in the same merge.
      const shownOperations = sendFix === "operation-key"
        ? new Set((res.data?.messages || []).map((row) => row?.clientOperationId).filter(Boolean).map(String))
        : null;
      const keep = (row) => !(shownOperations && row.pending && row.operationId && shownOperations.has(String(row.operationId)));
      setMessages((prev) => (
        since
          ? mergeById([...prev.filter(keep), ...nextMessages])
          : appendOlder
            ? mergeById([...nextMessages, ...prev])
            : [
                ...nextMessages,
                ...threadLoadOrderRef.current.keepAfterFull(load, prev.filter((row) => !row.pending && !row.failed), nextMessages.map((row) => row.id)),
                ...prev.filter((row) => (row.pending || row.failed) && String(row.threadId) === String(id) && keep(row)),
              ]
      ));
      const nextPagination = res.data?.pagination || { hasMore: false, nextBefore: null, limit: 40 };
      setPagination((prev) => ({ ...prev, ...nextPagination }));
      const newest = nextMessages[nextMessages.length - 1];
      const nextSince = nextPagination?.nextSince || buildCursor(newest?.createdAt, newest?.id);
      if (!appendOlder && (nextSince || (!since && nextMessages.length === 0)) && threadLoadOrderRef.current.mayMoveCursor(load)) {
        mainSinceCursorRef.current = nextSince || null;
      }
      note("load_land", { load, as: kind, ids: nextMessages.map((m) => String(m.id)), cursor: mainSinceCursorRef.current });
      if (pendingSends.size) afterLoadWithPendingSends(nextMessages, res.data?.messages || []);
      if (owedSince) {
        if (mainSinceCursorRef.current) void loadThread(id, { since: mainSinceCursorRef.current, silent: true });
        else void rereadOpenConversationRef.current?.("main", id);
      }
      return nextMessages;
    } catch (error) {
      note("load_error", { load, as: kind, status: error?.response?.status ?? null });
      return [];
    } finally {
      loadsInFlight -= 1;
      if (!silent) {
        if (!appendOlder && !since) setLoadingThread(false);
      }
    }
  }

  // ── Derived values (1259-1269) ───────────────────────────────────────────
  const newestMainMessageId = () => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const row = messages[index];
      if (row?.pending || row?.failed || String(row?.senderId ?? "") === String(userId ?? "")) continue;
      return String(row?.id ?? "");
    }
    return "";
  };
  const mainConversationVisible = () => Boolean(selectedThreadId) && !isHidden && (!isPhone || phoneThreadOpen);
  const mainConversationOnScreen = () => mainConversationVisible() && !loadingThread;

  // ── The read credit effect (1274-1306), or a proposed replacement ────────
  let readsInFlight = 0;
  const creditEffect = () => {
    if (!mainConversationOnScreen() || !newestMainMessageId()) return;
    const threadKey = String(selectedThreadId);
    if (loadedThreadKey !== threadKey) return;
    const newest = newestMainMessageId();
    const previousCredit = readCreditRef.current.get(threadKey);
    if (previousCredit === newest) return;
    readCreditRef.current.set(threadKey, newest);
    if (glue.credit) {
      glue.credit({ threadKey, previousCredit, newest, fold: ownReadEchoRef.current, http, note, reread: () => void rereadOpenConversationRef.current?.("main", threadKey), readCreditRef, track: (p) => { readsInFlight += 1; return p.finally(() => { readsInFlight -= 1; }); } });
      return;
    }
    if (previousCredit) { ownReadEchoRef.current.expect(threadKey); note("expect", { threadKey }); }
    note("read_post", { credit: newest, armed: Boolean(previousCredit) });
    readsInFlight += 1;
    http.post(`/rora/main/messages/threads/${threadKey}/read`).then((res) => {
      const moved = res?.data?.changed === true;
      const reread = ownReadEchoRef.current.settle(threadKey, moved);
      note("read_answer", { changed: res?.data?.changed ?? null, reread });
      if (reread) void rereadOpenConversationRef.current?.("main", threadKey);
    }).catch(() => {
      const reread = ownReadEchoRef.current.cancel(threadKey);
      note("read_failed", { reread });
      if (reread) void rereadOpenConversationRef.current?.("main", threadKey);
      if (readCreditRef.current.get(threadKey) === newest) readCreditRef.current.delete(threadKey);
    }).finally(() => { readsInFlight -= 1; });
  };

  // ── Visibility effect (1564-1571) ────────────────────────────────────────
  const visibilityEffect = () => {
    mainConversationVisibleRef.current = mainConversationVisible();
    if (!mainConversationVisible()) return;
    const threadKey = String(selectedThreadId);
    if (staleMainThreadRef.current !== threadKey) return;
    staleMainThreadRef.current = null;
    note("stale_reread_on_visible");
    void rereadOpenConversation("main", threadKey);
  };

  function runEffects() {
    effectsRunning += 1;
    try {
      const creditDeps = [loadedThreadKey, mainConversationOnScreen(), selectedThreadId, newestMainMessageId()].join("|");
      if (creditDeps !== lastDeps.credit) { lastDeps.credit = creditDeps; creditEffect(); }
      const visibilityDeps = [mainConversationVisible(), selectedThreadId].join("|");
      if (visibilityDeps !== lastDeps.visibility) { lastDeps.visibility = visibilityDeps; visibilityEffect(); }
    } finally { effectsRunning -= 1; }
  }

  // ── The thread subscription (1604-1700) ──────────────────────────────────
  let handlersRunning = 0;
  const handler = (fn) => async (...args) => { handlersRunning += 1; try { return await fn(...args); } finally { handlersRunning -= 1; } };
  const classify = glue.classify
    ? (fold, key, eventType, event) => glue.classify(fold, key, eventType, event, ownReadEcho)
    : (fold, key, eventType) => ownReadEcho.classifyThreadEvent(fold, key, eventType);
  const sub = adapter.subscribeToThreadInserts({
    mode: "main",
    threadId: String(selectedThreadId),
    onInsert: handler(async (payload) => {
      realtimeState = "on";
      const next = toMainMessage(payload?.new || {});
      if (!next?.id) return;
      note("content_event", { id: String(next.id) });
      setMessages((prev) => cursorUtils.dedupeById([...prev, next]));
      const nextCursor = buildCursor(next.createdAt, next.id);
      if (nextCursor) mainSinceCursorRef.current = nextCursor;
    }),
    onUpdate: handler(async (event) => {
      realtimeState = "on";
      const id = selectedThreadId;
      if (event?.eventType === "RESYNC" && event?.reason === "subscribed") {
        const threadKey = String(id);
        note("resync_subscribed", { loaded: loadedThreadRef.current === threadKey, cursor: mainSinceCursorRef.current });
        if (loadedThreadRef.current === threadKey && mainSinceCursorRef.current) {
          await loadThread(id, { since: mainSinceCursorRef.current, silent: true });
        } else if (loadedThreadRef.current === threadKey) {
          await rereadOpenConversation("main", id);
        } else {
          sinceAfterOpenRef.current.add(threadKey);
        }
        return;
      }
      const verdict = classify(ownReadEchoRef.current, id, event?.eventType, event);
      note("doorbell", { eventType: event?.eventType, reason: event?.reason ?? null, verdict });
      if (verdict === "echo") {
        if (glue.echoFetch !== false && mainSinceCursorRef.current) await loadThread(id, { since: mainSinceCursorRef.current, silent: true });
        return;
      }
      await rereadOpenConversation("main", id);
    }),
    onDelete: handler(async () => { await rereadOpenConversation("main", selectedThreadId); }),
    onStatus: (status) => {
      const normalized = String(status || "").trim().toUpperCase();
      if (normalized === "SUBSCRIBED") realtimeState = "on";
      else if (["CHANNEL_ERROR", "TIMED_OUT", "TOKEN_UNAVAILABLE", "CLOSED"].includes(normalized)) realtimeState = "off";
      else if (["CONNECTING", "JOINING"].includes(normalized)) realtimeState = "connecting";
      note("status", { status: normalized });
    },
  });

  // ── Opening (1188-1210) ──────────────────────────────────────────────────
  threadLoadOrderRef.current.reset();
  const opened = loadThread(selectedThreadId, { before: null, appendOlder: false, since: null, silent: false });
  commit();

  // ── Own send (2570-2577 settle; 2662-2679: no cursor jump, no reload) ────
  async function send(text) {
    const optimisticId = `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setMessages((prev) => [...prev, { id: optimisticId, threadId: selectedThreadId, senderId: Number(userId), body: text, pending: true, createdAt: new Date().toISOString() }]);
    const res = await http.post("/rora/main/messages/send", { threadId: selectedThreadId, text }, { headers: { "Idempotency-Key": crypto.randomUUID() } });
    const payload = toMainMessage(res.data?.payload || {});
    setMessages((prev) => (
      prev.some((row) => String(row.id) === String(payload.id))
        ? prev.filter((row) => String(row.id) !== String(optimisticId))
        : prev.map((row) => (String(row.id) === String(optimisticId) ? { ...payload, pending: false } : row))
    ));
    return payload;
  }

  // ── An own send whose answer is lost (deliverQueuedMessage 2580-2680 with
  // reliableActions.js and reliableSendPolicy.js: one operation id, used as the
  // Idempotency-Key; a send with no answer is retried after 1.5 s, 3 s, ... and
  // a retry checks the operation first; settleSentMessage 2570-2577).
  // `sendFix` (proposed, not installed):
  //   "check-on-own-row"  a load that brings an own message while a send's
  //                       outcome is unknown runs that send's check at once;
  //   "operation-key"     the server returns `clientOperationId` on the
  //                       caller's own rows and a load folds the pending row
  //                       whose operation it names.
  const SEND_RETRY_DELAYS_MS = [1500, 3000, 6000, 12000, 20000];
  let sendFix = null;
  function afterLoadWithPendingSends(rows, raw) {
    if (sendFix === "check-on-own-row") {
      const own = rows.some((row) => String(row.senderId) === String(userId));
      if (!own) return;
      for (const entry of pendingSends.values()) {
        entry.sawOwnRow = true;
        if (entry.state === "unknown" && entry.wake) { note("send_check_now"); entry.wake(); }
      }
      return;
    }
    if (sendFix === "operation-key") {
      // The merge above already dropped the pending row; the send is settled.
      const byOperation = new Map(raw.filter((row) => row?.clientOperationId).map((row) => [String(row.clientOperationId), row]));
      for (const [optimisticId, entry] of pendingSends) {
        const committed = byOperation.get(entry.operationId);
        if (!committed) continue;
        note("send_folded_by_operation", { optimisticId, id: String(committed.id) });
        entry.state = "confirmed";
        entry.wake?.();
      }
    }
  }
  function settle(optimisticId, payload) {
    setMessages((prev) => (
      prev.some((row) => String(row.id) === String(payload.id))
        ? prev.filter((row) => String(row.id) !== String(optimisticId))
        : prev.map((row) => (String(row.id) === String(optimisticId) ? { ...payload, pending: false } : row))
    ));
  }
  async function sendReliably(text, { fix = null } = {}) {
    sendFix = fix;
    const optimisticId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const operationId = crypto.randomUUID();
    const entry = { operationId, state: "sending", wake: null };
    pendingSends.set(optimisticId, entry);
    setMessages((prev) => [...prev, { id: optimisticId, threadId: selectedThreadId, senderId: Number(userId), body: text, createdAt: new Date().toISOString(), pending: true, operationId }]);
    note("send_start", { optimisticId, operationId });
    let result = null;
    try {
      for (let attempt = 0; ; attempt += 1) {
        if (entry.state === "confirmed") return null;
        try {
          if (attempt === 0) {
            result = await http.post("/rora/main/messages/send", { threadId: selectedThreadId, text }, { headers: { "Idempotency-Key": operationId } });
          } else {
            try {
              const resolved = await http.get(`/rora/main/actions/main_message/${operationId}`);
              result = { data: resolved.data.result, reconciled: true };
            } catch (error) {
              if (error?.response?.status !== 404) throw error;
              result = await http.post("/rora/main/messages/send", { threadId: selectedThreadId, text }, { headers: { "Idempotency-Key": operationId } });
            }
          }
          break;
        } catch (error) {
          if (error?.response) throw error;
          if (entry.state === "confirmed") return null;
          entry.state = "unknown";
          note("send_unknown", { optimisticId, attempt, retryInMs: SEND_RETRY_DELAYS_MS[attempt] });
          // check-on-own-row: a load already showed an own message: check now.
          if (sendFix === "check-on-own-row" && entry.sawOwnRow) { note("send_check_now"); continue; }
          await new Promise((resolve) => {
            const timer = setTimeout(resolve, SEND_RETRY_DELAYS_MS[attempt]);
            entry.wake = () => { clearTimeout(timer); resolve(); };
          });
          entry.wake = null;
        }
      }
      if (entry.state === "confirmed") return null;
      const payload = toMainMessage(result?.data?.payload || {});
      settle(optimisticId, payload);
      note("send_settled", { optimisticId, id: String(payload.id), reconciled: Boolean(result?.reconciled) });
      return payload;
    } finally {
      pendingSends.delete(optimisticId);
    }
  }

  return {
    device, log, opened, loadThread, send, sendReliably,
    observe(fn) { observers.add(fn); return () => observers.delete(fn); },
    get messages() { return messages; },
    get cursor() { return mainSinceCursorRef.current; },
    get pagination() { return pagination; },
    get fold() { return ownReadEchoRef.current; },
    realtimeState: () => realtimeState,
    /** The person leaves the app or comes back (document.hidden). */
    setVisible(value) { isHidden = !value; note("visible", { value }); commit(); },
    /** What the active poll does when it fires (1396-1414). */
    poll() { if (!mainSinceCursorRef.current) return Promise.resolve([]); return loadThread(selectedThreadId, { since: mainSinceCursorRef.current, silent: true }); },
    /** What the person sees: delivered rows only, as [{ id, body, editedAt }]. */
    view() {
      return messages.filter((row) => !row.pending && !row.failed)
        .map((row) => ({ id: String(row.id), body: row.body, editedAt: row.editedAt || null }))
        .sort((a, b) => Number(a.id) - Number(b.id));
    },
    order() { return messages.filter((row) => !row.pending && !row.failed).map((row) => String(row.id)); },
    loadCounts() {
      const starts = log.filter((e) => e.kind === "load_start");
      return { full: starts.filter((e) => e.as === "full").length, since: starts.filter((e) => e.as === "since").length };
    },
    busy() {
      return Boolean(effectTimer) || effectsRunning > 0 || handlersRunning > 0 || rereadRuns > 0 || loadsInFlight > 0 || readsInFlight > 0 || pendingSends.size > 0 || device.inFlight() > 0;
    },
    /** Wait until nothing is in flight and nothing more is scheduled (a reread waits 200 ms first). */
    async idle({ settleMs = 450, timeoutMs = 20_000 } = {}) {
      const until = Date.now() + timeoutMs;
      let quietSince = null;
      for (;;) {
        if (this.busy()) quietSince = null;
        else if (quietSince == null) quietSince = Date.now();
        else if (Date.now() - quietSince >= settleMs) return;
        if (Date.now() > until) throw new Error(`${device.name}: never went idle`);
        await sleep(25);
      }
    },
    async waitFor(predicate, what, timeoutMs = 10_000, from = 0) {
      const until = Date.now() + timeoutMs;
      for (;;) {
        const hit = log.slice(from).find(predicate);
        if (hit) return hit;
        if (Date.now() > until) throw new Error(`${device.name}: timed out waiting for ${what}`);
        await sleep(10);
      }
    },
    /** Wait for a log entry written after `mark` (a `log.length` taken earlier). */
    async waitAfter(mark, predicate, what, timeoutMs = 10_000) {
      return this.waitFor(predicate, what, timeoutMs, mark);
    },
    close() { sub.unsubscribe(); },
  };
}
