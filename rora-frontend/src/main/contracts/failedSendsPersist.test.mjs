import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { attachRecoveryBoundary, createRecoveryStore, RECOVERY_KEY } from "../../platform/recoveryStore.js";
import { createSessionBoundary } from "../../platform/sessionBoundary.js";
import { createReliableActions } from "../../platform/reliableActions.js";
import { sendFailureDecision, stoppedSendLabel } from "../../platform/reliableSendPolicy.js";
import {
  createUnsentSends,
  FILES_NOT_KEPT,
  liveSendRows,
  unsentEntry,
  unsentMeta,
  unsentPayload,
  unsentRow,
  UNSENT_PER_CONVERSATION,
} from "../messages/lib/unsentSends.js";

/**
 * A DM that did not go stays in its conversation until it is retried or
 * deleted (MessagesSection's send queue; unsentSends.js; reliableActions.js).
 *
 * Owner, iPhone, C5 6 Oct (iamnaym0ri and mr.jj): a video send was refused,
 * then a plain text did not go either; after a message in another
 * conversation, both had vanished, and the server had neither. "They
 * shouldn't just vanish because they weren't sent." Reproduced on the A16
 * (runs/wm1/owner-failed-persist.json): a text whose POST was answered 413
 * { message: "File too large" } showed "Not sent · File too large Tap to try
 * again"; after another conversation and back its row was gone while the
 * journal still held it; after Messages was left and opened again it was sent
 * by itself (server id 277).
 *
 * These cases replay the component's own decisions (copied below, without its
 * waits, and pinned by the wiring tests at the end) on the real journal,
 * recovery store, session boundary, send policy and unsentSends.js, on one
 * phone whose storage outlives Messages being left and the app restarting,
 * against a fake API that stores a message once per operation ID.
 *
 * Integrated with the media-safety client (server/c6-integration): each DM
 * submission has its own journal entry, saved before the composer clears, and
 * one queue per conversation. So a kept refusal holds nothing back, and
 * deleting a message whose operation the journal still holds asks the server
 * to cancel it first (it never arrives later; already stored, it shows as
 * sent). The harness below replays those decisions.
 *
 * Run: node --test src/main/contracts/failedSendsPersist.test.mjs
 */

const ME = 7;
const PEER = 9;
const THREAD = 2;
const OTHER = 209;
const HISTORY = Object.freeze([
  { id: 229, threadId: THREAD, senderId: PEER, body: "hello", meta: {}, createdAt: "2026-10-06T15:15:12.000Z", pending: false },
  { id: 252, threadId: THREAD, senderId: ME, body: "earlier", meta: {}, createdAt: "2026-10-06T15:31:00.000Z", pending: false },
]);

const memory = () => {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
};
const answered = (status, data = {}) => Object.assign(new Error(`status ${status}`), { response: { status, data } });
const offline = () => Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" });
const mergeById = (rows) => [...new Map(rows.map((row) => [String(row.id), row])).values()];
// sendMainMessage's ids are unique across mounts (tmp_<time>_<random>).
let typed = 0;
const draft = (name, type, size) => ({ file: new File([new Uint8Array(4)], name, { type }), name, type, size, previewUrl: `blob:https://localhost/${name}` });

// The API: stores a message once per operation ID; `refuse` answers instead.
// Its cancel route (media safety, operationService.cancelOperationRequest)
// answers with the committed message, or tombstones the operation so it can
// never be stored later.
function api() {
  const stored = new Map();
  const posts = [];
  const cancels = [];
  const tombstones = new Set();
  let refuse = null;
  return {
    stored,
    posts,
    cancels,
    refuse(next) { refuse = next; },
    copies: (text) => [...stored.values()].filter((row) => row.body === text).map((row) => row.id),
    http: {
      post: async (url, body, { headers } = {}) => {
        const cancel = url.match(/\/rora\/main\/actions\/[^/]+\/([^/]+)\/cancel$/);
        if (cancel) {
          cancels.push(cancel[1]);
          if (stored.has(cancel[1])) return { status: 200, data: { state: "committed", committed: true, result: { payload: stored.get(cancel[1]) } } };
          tombstones.add(cancel[1]);
          return { status: 200, data: { state: "cancelled" } };
        }
        const key = headers["Idempotency-Key"];
        if (tombstones.has(key)) throw answered(409, { code: "operation_cancelled", definite: true, operation: { state: "cancelled" } });
        const form = typeof body?.get === "function";
        const text = form ? body.get("text") || "" : body.text;
        const files = form ? body.getAll("attachments").map((file) => file.name) : [];
        posts.push({ key, text, files });
        const refusal = refuse?.({ key, text, files });
        if (refusal) throw refusal;
        if (!stored.has(key)) {
          stored.set(key, { id: 276 + stored.size + 1, threadId: THREAD, senderId: ME, body: text || "[attachment]", meta: {}, createdAt: new Date().toISOString() });
        }
        return { data: { payload: stored.get(key) } };
      },
      get: async (url) => {
        const key = url.split("/").pop();
        if (!stored.has(key)) throw answered(404, { code: "operation_not_found" });
        return { data: { result: { payload: stored.get(key) } } };
      },
    },
  };
}

// One phone. `launch` is an app start: a new store, journal and session
// boundary on the same storage (localStorage).
function phone() {
  const storage = memory();
  const server = api();
  let ops = 0;
  const launch = (account = ME) => {
    const store = createRecoveryStore({ storage });
    const boundary = createSessionBoundary();
    attachRecoveryBoundary(store, boundary);
    boundary.reset(account, { reason: "session_start" });
    const journal = createReliableActions({
      store, boundary, http: server.http, uuid: () => `00000000-0000-4000-8000-${String(++ops).padStart(12, "0")}`,
      // useReliableAction's body: the same files again, or attachment_reselect.
      buildBody: async (snapshot, files = []) => {
        if (snapshot.format === "json") return snapshot.fields;
        const form = new FormData();
        for (const [field, value] of snapshot.fields) form.append(field, value);
        for (const [index, descriptor] of snapshot.files.entries()) {
          const file = files[index];
          if (!(file instanceof File) || file.name !== descriptor.name) {
            throw Object.assign(new Error("Reselect the same attachment files, then retry the saved submission. Its text has been kept."), { code: "attachment_reselect" });
          }
          form.append(descriptor.field, file, descriptor.name);
        }
        return form;
      },
    });
    return { store, boundary, journal, unsent: createUnsentSends(store), account };
  };
  const keys = () => (JSON.parse(storage.getItem(RECOVERY_KEY) || "{\"rows\":[]}").rows || []).map((row) => row.key).sort();
  // A submission's journal key names its conversation and the submission.
  const shapes = () => keys().map((key) => key.replace(/^(action:message:main:\d+):.+$/, "$1:<submission>"));
  return { storage, server, launch, keys, shapes };
}

// One mount of Messages: its queues, its stopped sends and the open
// conversation's rows, as MessagesSection keeps them (C6 integrated with the
// media-safety client: one journal entry per submission, saved before it is
// sent; one queue per conversation, here drained in turn and without waits).
function messages(app) {
  const { journal, unsent, account } = app;
  const queue = [];
  const failedSends = new Map();
  // preparingScopesRef: submissions this screen is saving (row written, job not queued yet).
  const preparing = new Set();
  let rows = [];
  let selected = null;
  let retries = 0;
  const conversation = (threadId) => `message:main:${threadId}`;
  // useReliableAction's submissionHandle: one saved submission.
  const handle = (scope) => ({
    scope,
    get: () => journal.get(account, scope),
    prepare: async (body) => {
      let snapshot = { format: "json", fields: body, files: [] };
      if (body instanceof FormData) {
        const fields = [], files = [];
        for (const [field, value] of body.entries()) {
          if (value instanceof File) files.push({ field, name: value.name, type: value.type, size: value.size });
          else fields.push([field, value]);
        }
        snapshot = { format: "form", fields, files };
      }
      return { row: journal.prepare(account, scope, { snapshot, kind: "main_message", endpoint: "/rora/main/messages/send" }) };
    },
    retry: (files) => journal.run(account, scope, { files }),
    check: () => journal.run(account, scope, { checkOnly: true }),
    clear: () => journal.clear(account, scope),
    remove: () => journal.cancelOperation(account, scope),
  });
  const forSubmission = (threadId, id) => handle(`${conversation(threadId)}:${id}`);
  // useReliableSubmissions' `saved`: this conversation's saved submissions,
  // including C5's one slot.
  const saved = (threadId) => journal.list(account, conversation(threadId));
  const jobs = () => [...queue, ...failedSends.values()];
  // The effect that keeps each send's row with its job.
  const show = (next) => {
    rows = next;
    for (const row of rows) {
      if (!row.pending && !row.failed) continue;
      for (const job of jobs()) if (String(job.optimisticId) === String(row.id)) job.row = row;
    }
  };
  // adoptUnsentSendsRef.current
  const adopt = (threadId) => {
    const savedScopes = new Map(saved(threadId).map(({ scope, row }) => [String(row.id), scope]));
    for (const entry of unsent.list(account, threadId)) {
      if (jobs().some((job) => String(job.optimisticId) === entry.id || (entry.op && job.op === entry.op))) continue;
      const scope = entry.op ? savedScopes.get(String(entry.op)) : null;
      const recovering = Boolean(scope);
      const gone = Boolean(entry.op) && !recovering;
      failedSends.set(entry.id, {
        optimisticId: entry.id, threadId, payload: unsentPayload(entry), files: [],
        recovering, refused: true, op: entry.op, final: gone || entry.files.length > 0,
        actions: recovering ? handle(scope) : null, row: unsentRow(entry, account, { retry: !gone }),
      });
    }
  };
  // deliverQueuedMessage: its decisions, without the waits.
  const deliver = async (job) => {
    let result = null, stopped = null;
    if (!Number.isInteger(job.attempt)) job.attempt = 0;
    for (;;) {
      try {
        result = await job.actions.retry(job.files.map((d) => d.file));
        break;
      } catch (error) {
        const decision = sendFailureDecision(error, job.attempt);
        job.attempt += 1;
        if (decision.action === "gone") {
          show(rows.filter((row) => row.id !== job.optimisticId));
          if (String(job.threadId) === String(selected)) adopt(job.threadId);
          return;
        }
        if (decision.action === "committed") { result = { data: {} }; break; }
        if (decision.action === "stop" || decision.action === "slot-taken") {
          stopped = decision.action === "stop" ? decision : { outcome: "unknown", reason: null };
          break;
        }
        if (job.giveUpAfter != null && job.attempt >= job.giveUpAfter) return; // the app closes mid-retry
      }
    }
    if (result?.cancelled || stopped?.outcome === "cancelled") {
      if (stopped) job.actions.clear();
      failedSends.delete(String(job.optimisticId));
      show(rows.filter((row) => row.id !== job.optimisticId));
      return;
    }
    const savedRow = stopped ? job.actions.get?.() : null;
    const released = job.actions.clear();
    if (stopped) {
      const stop = { pending: false, failed: true, failUnknown: stopped.outcome === "unknown", failLabel: stoppedSendLabel(stopped.outcome, stopped.reason), ...(released ? { postedAfter: null } : {}) };
      const refused = stopped.outcome === "refused";
      const op = released ? null : savedRow?.id || null;
      const failed = { ...job, recovering: !released, refused, op, row: job.row && { ...job.row, ...stop } };
      failedSends.set(String(job.optimisticId), failed);
      if (refused) unsent.keep(account, job.threadId, unsentEntry(failed, { outcome: stopped.outcome, reason: stopped.reason, op }));
      show(rows.map((row) => (row.id === job.optimisticId ? { ...row, ...stop } : row)));
      return;
    }
    const payload = result.data.payload;
    if (!payload) {
      show(rows.filter((row) => row.id !== job.optimisticId));
      return;
    }
    show(rows.some((row) => row.id === payload.id)
      ? rows.filter((row) => row.id !== job.optimisticId)
      : rows.map((row) => (row.id === job.optimisticId ? { ...payload, pending: false } : row)));
  };
  const drain = async () => {
    while (queue.length > 0) {
      await deliver(queue[0]);
      queue.shift();
    }
  };
  // The saved-submission recovery effect (leftover sends).
  const leftover = (threadId) => {
    adopt(threadId);
    const keptOps = new Set(unsent.list(account, threadId).map((entry) => entry.op).filter(Boolean));
    let queued = false;
    for (const { scope, row: left } of saved(threadId)) {
      const owned = (job) => job.actions?.scope === scope;
      if (keptOps.has(String(left.id)) || preparing.has(scope) || queue.some(owned) || [...failedSends.values()].some(owned)) continue;
      const actions = handle(scope);
      if (left.state === "confirmed") { actions.clear(); continue; }
      const fields = Array.isArray(left.snapshot?.fields) ? Object.fromEntries(left.snapshot.fields) : left.snapshot?.fields || {};
      const optimisticId = `tmp_saved_${left.id}`;
      const entry = unsentEntry({ optimisticId, threadId, payload: fields, files: left.snapshot?.files }, { reason: left.message || null });
      if (left.state === "failed") {
        unsent.keep(account, threadId, { ...entry, createdAt: new Date(left.at).toISOString() });
        actions.clear();
        adopt(threadId);
        const kept = failedSends.get(optimisticId)?.row;
        if (kept && !rows.some((row) => row.id === optimisticId)) show([...rows, kept]);
        continue;
      }
      const needsFiles = entry.files.length > 0;
      const shown = {
        id: optimisticId, threadId, senderId: account, body: entry.text.trim() || "[attachment]", createdAt: new Date(left.at).toISOString(),
        pending: !needsFiles, failed: needsFiles, failUnknown: needsFiles, meta: unsentMeta(entry),
      };
      if (!rows.some((row) => row.id === optimisticId)) show([...rows, shown]);
      if (needsFiles) {
        failedSends.set(optimisticId, { optimisticId, threadId, payload: unsentPayload(entry), files: [], recovering: true, needsFiles: true, op: left.id, row: shown, actions });
        continue;
      }
      queue.unshift({ optimisticId, threadId, payload: unsentPayload(entry), files: [], recovering: true, op: left.id, row: shown, actions });
      queued = true;
    }
    return queued ? drain() : Promise.resolve();
  };
  return {
    failedSends,
    queue,
    get rows() { return rows; },
    /** Opens a conversation whose server rows are `server` (from memory or its load); resolves once its leftover sends, if any, have run. */
    open(threadId, server = []) {
      selected = threadId;
      adopt(threadId);
      show(mergeById([...server, ...liveSendRows(jobs(), threadId)]));
      return leftover(threadId);
    },
    /**
     * sendMainMessage (saved first, then the composer is cleared), then its queue.
     * `whileSaving` runs between the journal's new row and the job joining its
     * queue: where a real tap renders, inside its own event (F-MW1).
     */
    async send(threadId, text, files = [], { giveUpAfter = null, whileSaving = null } = {}) {
      const optimisticId = `tmp_${++typed}`;
      const row = {
        id: optimisticId, threadId, senderId: account, body: text || "[attachment]", createdAt: new Date(Date.now() + typed).toISOString(), pending: true,
        meta: files.length ? { attachments: files.map((d) => ({ name: d.name, type: d.type, url: d.previewUrl, size: d.size })) } : {},
      };
      if (String(threadId) === String(selected)) show([...rows, row]);
      let payload = { threadId, text };
      if (files.length) {
        payload = new FormData();
        payload.append("threadId", String(threadId));
        if (text) payload.append("text", text);
        files.forEach((d) => payload.append("attachments", d.file, d.name));
      }
      const actions = forSubmission(threadId, optimisticId);
      preparing.add(actions.scope);
      await actions.prepare(payload);
      if (whileSaving) await whileSaving({ leftover: () => leftover(threadId), rows: () => rows });
      queue.push({ optimisticId, threadId, payload, files, row, actions, giveUpAfter });
      preparing.delete(actions.scope);
      await drain();
      return optimisticId;
    },
    /** retryFailedMainMessage: the row's tap. */
    async tap(id, { whileSaving = null } = {}) {
      const job = failedSends.get(String(id));
      if (!job || job.final) return false;
      const sameOperation = Boolean(job.recovering && job.actions);
      let actions = job.actions;
      if (!sameOperation) {
        actions = forSubmission(job.threadId, `${id}_r${++retries}`);
        preparing.add(actions.scope);
        await actions.prepare(job.payload);
        if (whileSaving) await whileSaving({ leftover: () => leftover(job.threadId), rows: () => rows });
      }
      failedSends.delete(String(id));
      if (job.refused) unsent.drop(account, job.threadId, id);
      const retried = { pending: true, failed: false, failUnknown: false, failLabel: null, createdAt: new Date().toISOString() };
      show(rows.map((row) => (row.id === id ? { ...row, ...retried } : row)));
      queue.push({ ...job, actions, recovering: sameOperation, attempt: 0, row: job.row && { ...job.row, ...retried } });
      preparing.delete(actions.scope);
      await drain();
      return true;
    },
    /** deleteFailedMainMessage: the row's "Delete message" / "Remove from this phone". */
    async remove(id) {
      const job = failedSends.get(String(id));
      const forget = () => {
        failedSends.delete(String(id));
        unsent.drop(account, job?.threadId ?? THREAD, id);
      };
      if (!job?.recovering || typeof job.actions?.remove !== "function") {
        forget();
        show(rows.filter((row) => row.id !== id));
        return { state: "dropped" };
      }
      const outcome = await job.actions.remove();
      forget();
      if (outcome?.state === "committed") {
        const payload = outcome.result?.payload;
        show(rows.some((row) => row.id === payload.id) ? rows.filter((row) => row.id !== id) : rows.map((row) => (row.id === id ? { ...payload, pending: false } : row)));
        job.actions.clear();
      } else {
        show(rows.filter((row) => row.id !== id));
      }
      return outcome;
    },
  };
}

// The cue's rows of ours, in order, as the device scripts record them.
const states = (screen, text) => screen.rows
  .filter((row) => Number(row.senderId) === ME && row.body === text)
  .map((row) => (row.failed ? `failed: ${row.failLabel}` : row.pending ? "pending" : "sent"));
const idOf = (screen, text) => screen.rows.find((row) => row.body === text)?.id;

const CUE = "[8B test] WM1 refused 180243";
const REFUSED = "failed: Not sent · File too large. Tap to try again";

test("the A16 case: a text refused with 413 stays through another conversation, Messages left and a restart, and is never posted by itself", async () => {
  const device = phone();
  let app = device.launch();
  let screen = messages(app);
  await screen.open(THREAD, HISTORY);
  device.server.refuse(() => answered(413, { message: "File too large" }));
  await screen.send(THREAD, CUE);
  assert.deepEqual(states(screen, CUE), [REFUSED]);
  // Released: no operation is left to resume, only the kept message.
  assert.deepEqual(device.keys(), ["unsent:message:main:2"]);
  device.server.refuse(null); // the harness lets requests through again

  await screen.open(OTHER, []);
  assert.deepEqual(states(screen, CUE), [], "not in another conversation");
  await screen.open(THREAD, HISTORY); // memory brings the server's rows only
  assert.deepEqual(states(screen, CUE), [REFUSED], "back in conversation 2");

  screen = messages(app); // Messages left and opened again
  await screen.open(THREAD, HISTORY);
  assert.deepEqual(states(screen, CUE), [REFUSED], "Messages left and reopened");

  app = device.launch(); // a restart
  screen = messages(app);
  await screen.open(THREAD, HISTORY);
  assert.deepEqual(states(screen, CUE), [REFUSED], "after a restart");
  assert.equal(device.server.posts.length, 1, "posted once, never again by itself");
  assert.deepEqual(device.server.copies(CUE), [], "server copies (expected none)");

  // Its tap sends it, as a new message, once; then it is kept no more.
  assert.equal(await screen.tap(idOf(screen, CUE)), true);
  assert.deepEqual(states(screen, CUE), ["sent"]);
  assert.equal(device.server.copies(CUE).length, 1);
  assert.notEqual(device.server.posts[1].key, device.server.posts[0].key, "a new operation: the refused one stored nothing");
  assert.deepEqual(device.keys(), []);
  app = device.launch();
  screen = messages(app);
  await screen.open(THREAD, [...HISTORY, ...device.server.stored.values()]);
  assert.deepEqual(states(screen, CUE), ["sent"]);
});

test("the owner's case: a refused video does not hold back the text after it, and both stay where they were sent", async () => {
  const device = phone();
  let app = device.launch();
  let screen = messages(app);
  await screen.open(THREAD, HISTORY);
  device.server.refuse(({ files }) => (files.length ? answered(413, { message: "File too large" }) : null));
  const video = draft("IMG_0042.MOV", "video/quicktime", 48_000_000);
  await screen.send(THREAD, "", [video]);
  await screen.send(THREAD, "did the video go?");
  assert.deepEqual(states(screen, "[attachment]"), [REFUSED]);
  assert.deepEqual(states(screen, "did the video go?"), ["sent"], "the refused video holds nothing back");
  assert.equal(device.server.copies("did the video go?").length, 1);

  // A message in another conversation, then back.
  await screen.open(OTHER, []);
  await screen.send(OTHER, "elsewhere");
  await screen.open(THREAD, [...HISTORY, device.server.stored.get(device.server.posts[1].key)]);
  assert.deepEqual(states(screen, "[attachment]"), [REFUSED], "the video is still there, with its preview");
  assert.equal(screen.rows.find((row) => row.body === "[attachment]").meta.attachments[0].url, video.previewUrl);

  // After a restart its file did not survive: it says so, offers no tap, and is never sent without it.
  app = device.launch();
  screen = messages(app);
  await screen.open(THREAD, [...HISTORY, ...device.server.stored.values()]);
  const kept = screen.rows.find((row) => row.body === "[attachment]");
  assert.equal(kept.failLabel, `Not sent · ${FILES_NOT_KEPT}`);
  assert.equal(kept.failRetry, false);
  assert.deepEqual(kept.meta.attachments, [{ name: "IMG_0042.MOV", type: "video/quicktime", size: 48_000_000 }], "by name, no link");
  assert.equal(await screen.tap(kept.id), false, "no tap");
  assert.equal(device.server.posts.filter((post) => post.files.length).length, 1, "the video was posted once");
  // Kept: words and names only, never bytes or a preview link.
  assert.doesNotMatch(device.storage.getItem(RECOVERY_KEY), /blob:|previewUrl/);
  // Deleting it sends nothing and it is gone for good.
  assert.equal((await screen.remove(kept.id)).state, "dropped");
  assert.deepEqual(device.server.cancels, [], "nothing of it was held: nothing to cancel");
  assert.deepEqual(states(screen, "[attachment]"), []);
  app = device.launch();
  screen = messages(app);
  await screen.open(THREAD, [...HISTORY, ...device.server.stored.values()]);
  assert.deepEqual(states(screen, "[attachment]"), []);
  assert.equal(device.server.posts.length, 3);
});

test("a refusal the journal keeps (409) says Not sent after a restart, is never posted by itself, holds nothing back, and a delete cancels it", async () => {
  // Integration change (media safety): each submission has its own journal
  // entry, so the kept refusal no longer holds its conversation's one slot and
  // a later message goes at once (C6 alone held it back "An earlier message is
  // still waiting" until the refusal was deleted). Deleting one whose operation
  // the journal still holds asks the server to cancel it first, so it can
  // never be stored later; nothing is sent.
  const device = phone();
  let app = device.launch();
  let screen = messages(app);
  await screen.open(THREAD, HISTORY);
  device.server.refuse(() => answered(409, { code: "conversation_closed", message: "This conversation was closed by everyone in it" }));
  await screen.send(THREAD, CUE);
  const label = "failed: Not sent · This conversation was closed by everyone in it. Tap to try again";
  assert.deepEqual(states(screen, CUE), [label]);
  assert.deepEqual(device.shapes(), ["action:message:main:2:<submission>", "unsent:message:main:2"], "kept by the journal and as Not sent");
  device.server.refuse(null); // the conversation could take it now

  app = device.launch();
  screen = messages(app);
  await screen.open(THREAD, HISTORY);
  assert.deepEqual(states(screen, CUE), [label], "shown as it stopped");
  assert.equal(device.server.posts.length, 1, "the leftover recovery left it alone");

  // A later message is not held back by it, and it is still not posted.
  await screen.send(THREAD, "after");
  assert.deepEqual(states(screen, "after"), ["sent"]);
  assert.equal(device.server.posts.length, 2);
  assert.deepEqual(device.server.copies(CUE), []);

  // Delete the refused one: its operation is cancelled on the server, nothing is sent.
  assert.equal((await screen.remove(idOf(screen, CUE))).state, "cancelled");
  assert.deepEqual(states(screen, CUE), []);
  assert.equal(device.server.cancels.length, 1);
  assert.deepEqual(device.keys(), [], "nothing is kept");
  app = device.launch();
  screen = messages(app);
  await screen.open(THREAD, [...HISTORY, ...device.server.stored.values()]);
  assert.deepEqual(states(screen, CUE), [], "deleted for good");
  assert.deepEqual(device.server.copies(CUE), []);
  assert.equal(device.server.posts.length, 2);
});

test("a stopped message whose outcome is unknown, removed from this phone: committed shows as sent, never \"recalled\"", async () => {
  // The server stored it but the answer was lost; the sender removes the row.
  const device = phone();
  const app = device.launch();
  const screen = messages(app);
  await screen.open(THREAD, HISTORY);
  device.server.refuse(({ key, text }) => {
    if (!device.server.stored.has(key)) device.server.stored.set(key, { id: 301, threadId: THREAD, senderId: ME, body: text, meta: {}, createdAt: new Date().toISOString() });
    return offline();
  });
  // The network is gone for the checks too, so the retries run out unconfirmed.
  const check = device.server.http.get;
  device.server.http.get = async () => { throw offline(); };
  await screen.send(THREAD, CUE);
  assert.deepEqual(states(screen, CUE), ["failed: Not confirmed · Tap to retry"]);
  device.server.http.get = check;
  device.server.refuse(null);
  assert.equal((await screen.remove(idOf(screen, CUE))).state, "committed");
  assert.deepEqual(states(screen, CUE), ["sent"], "the real message, never \"recalled\"");
  assert.deepEqual(device.server.copies(CUE), [301]);
  assert.deepEqual(device.keys(), []);
});

test("a kept refusal retried by its tap goes under its own operation, so it can never arrive twice", async () => {
  const device = phone();
  const app = device.launch();
  let screen = messages(app);
  await screen.open(THREAD, HISTORY);
  device.server.refuse(() => answered(409, { code: "legal_version_stale" }));
  await screen.send(THREAD, CUE);
  device.server.refuse(null);
  screen = messages(app);
  await screen.open(THREAD, HISTORY);
  await screen.tap(idOf(screen, CUE));
  assert.deepEqual(states(screen, CUE), ["sent"]);
  assert.equal(new Set(device.server.posts.map((post) => post.key)).size, 1, "one operation ID for both posts");
  assert.equal(device.server.copies(CUE).length, 1);
  assert.deepEqual(device.keys(), []);
});

test("an unknown outcome stays visible, and after a restart it is checked and resumed once under the same operation", async () => {
  const device = phone();
  let app = device.launch();
  let screen = messages(app);
  await screen.open(THREAD, HISTORY);
  // No answer at all; the app closes during the retries.
  device.server.refuse(() => offline());
  await screen.send(THREAD, CUE, [], { giveUpAfter: 2 });
  assert.deepEqual(app.journal.list(ME, "message:main:2").map(({ row }) => row.state), ["unknown"]);
  assert.deepEqual(device.shapes(), ["action:message:main:2:<submission>"], "the journal keeps it; it is not kept as Not sent");

  device.server.refuse(null);
  app = device.launch();
  screen = messages(app);
  const resumed = screen.open(THREAD, HISTORY);
  assert.deepEqual(states(screen, CUE), ["pending"], "visible while it is checked");
  await resumed;
  assert.deepEqual(states(screen, CUE), ["sent"]);
  const keys = device.server.posts.map((post) => post.key);
  assert.equal(new Set(keys).size, 1, "every post under the same operation");
  assert.equal(keys.length, 3, "two unanswered tries, then one resume");
  assert.equal(device.server.copies(CUE).length, 1, "stored once");

  // Once: nothing is left to resume.
  app = device.launch();
  screen = messages(app);
  await screen.open(THREAD, [...HISTORY, ...device.server.stored.values()]);
  assert.deepEqual(states(screen, CUE), ["sent"]);
  assert.equal(device.server.posts.length, 3);
});

test("an answer lost after the server stored it: the resume finds it by its operation and posts nothing", async () => {
  const device = phone();
  let app = device.launch();
  let screen = messages(app);
  await screen.open(THREAD, HISTORY);
  device.server.refuse(({ key, text }) => {
    if (!device.server.stored.has(key)) device.server.stored.set(key, { id: 300, threadId: THREAD, senderId: ME, body: text, meta: {}, createdAt: new Date().toISOString() });
    return offline();
  });
  await screen.send(THREAD, CUE, [], { giveUpAfter: 1 });
  device.server.refuse(null);
  app = device.launch();
  screen = messages(app);
  await screen.open(THREAD, HISTORY);
  assert.deepEqual(states(screen, CUE), ["sent"]);
  assert.equal(device.server.posts.length, 1, "checked, not posted again");
  assert.deepEqual(device.keys(), []);
});

test("rows of sends still on their way or stopped come back whenever their conversation's rows are replaced", async () => {
  const device = phone();
  const app = device.launch();
  const screen = messages(app);
  await screen.open(THREAD, HISTORY);
  device.server.refuse(() => answered(400, { code: "invalid_gif" }));
  await screen.send(THREAD, "refused"); // released: holds nothing back
  device.server.refuse(() => offline());
  await screen.send(THREAD, "no answer"); // retries run out: stopped unconfirmed
  assert.deepEqual(states(screen, "no answer"), ["failed: Not confirmed · Tap to retry"]);
  assert.deepEqual(states(screen, "refused"), ["failed: Not sent · That GIF couldn’t be sent. Try another. Tap to try again"]);
  const order = screen.rows.map((row) => row.id);
  await screen.open(OTHER, []);
  assert.equal(screen.rows.length, 0);
  await screen.open(THREAD, HISTORY);
  assert.deepEqual(screen.rows.map((row) => row.id), order, "the same rows, in the same order");
  assert.deepEqual(states(screen, "no answer"), ["failed: Not confirmed · Tap to retry"]);
  // A pending one too: its row travels with its job while it waits its turn.
  const queued = { optimisticId: "tmp_waiting", threadId: THREAD, row: { id: "tmp_waiting", threadId: THREAD, senderId: ME, body: "waiting", createdAt: new Date(Date.now() + 60_000).toISOString(), pending: true, meta: {} } };
  screen.queue.push(queued);
  await screen.open(OTHER, []);
  await screen.open(THREAD, HISTORY);
  assert.deepEqual(states(screen, "waiting"), ["pending"]);
  assert.equal(screen.rows.at(-1).id, "tmp_waiting", "oldest first: it is the newest");
  screen.queue.length = 0;
});

test("another run of the same operation settled it (Messages left mid-send): this run's row stands for nothing, and the kept row shows once", async () => {
  const device = phone();
  const app = device.launch();
  const screen = messages(app);
  await screen.open(THREAD, HISTORY);
  // The new screen's leftover row and job for an operation still in the journal.
  device.server.refuse(() => answered(409, { code: "legal_version_stale" }));
  await assert.rejects(app.journal.run(ME, "message:main:2", { snapshot: { format: "json", fields: { threadId: THREAD, text: CUE }, files: [] }, kind: "main_message", endpoint: "/send" }));
  const op = app.journal.get(ME, "message:main:2").id;
  const row = { id: `tmp_saved_${op}`, threadId: THREAD, senderId: ME, body: CUE, createdAt: new Date().toISOString(), pending: true, meta: {} };
  // ...while the earlier screen's run released it and kept it as Not sent.
  app.unsent.keep(ME, THREAD, unsentEntry({ optimisticId: "tmp_old", threadId: THREAD, payload: { text: CUE } }, { reason: "Refused." }));
  app.journal.clear(ME, "message:main:2");
  app.journal.discard(ME, "message:main:2");
  device.server.refuse(null);
  screen.queue.push({ optimisticId: row.id, threadId: THREAD, payload: { text: CUE }, files: [], recovering: true, op, row, actions: {
    retry: (files) => app.journal.run(ME, "message:main:2", { files }),
    clear: () => app.journal.clear(ME, "message:main:2"),
    saved: () => app.journal.get(ME, "message:main:2"),
  } });
  await screen.open(THREAD, HISTORY);
  await screen.send(THREAD, "next"); // drains the queue
  assert.deepEqual(states(screen, CUE), ["failed: Not sent · Refused. Tap to try again"], "one row, the kept one; never a new Not sent of its own");
  assert.deepEqual(device.server.copies(CUE), []);
});

test("account boundaries: another account never reads a kept message, and a switch forgets it", async () => {
  const device = phone();
  let app = device.launch(ME);
  let screen = messages(app);
  await screen.open(THREAD, HISTORY);
  device.server.refuse(() => answered(403, { code: "blocked_user", message: "Cannot send message to this user" }));
  await screen.send(THREAD, CUE);
  assert.equal(app.unsent.list(ME, THREAD).length, 1);
  assert.deepEqual(app.unsent.list(PEER, THREAD), [], "another account, the same conversation ID");
  assert.equal(app.unsent.keep(null, THREAD, app.unsent.list(ME, THREAD)[0]), false, "never without an account");
  // Another account signs in on this phone.
  app.boundary.reset(PEER, { reason: "account_change" });
  assert.deepEqual(app.unsent.list(ME, THREAD), [], "forgotten with the drafts");
  app = device.launch(PEER);
  screen = messages(app);
  await screen.open(THREAD, HISTORY);
  assert.deepEqual(screen.rows.filter((row) => row.failed), []);
});

test("a conversation keeps its latest stopped messages, one per operation", () => {
  const store = createRecoveryStore({ storage: memory() });
  const unsent = createUnsentSends(store);
  for (let index = 0; index < UNSENT_PER_CONVERSATION + 3; index += 1) {
    assert.equal(unsent.keep(ME, THREAD, unsentEntry({ optimisticId: `tmp_${index}`, threadId: THREAD, payload: { text: `m${index}` } })), true);
  }
  const kept = unsent.list(ME, THREAD);
  assert.equal(kept.length, UNSENT_PER_CONVERSATION);
  assert.equal(kept[0].text, "m3");
  // The same operation kept again replaces its earlier copy.
  unsent.keep(ME, THREAD, unsentEntry({ optimisticId: "tmp_a", threadId: THREAD, payload: { text: "x" } }, { op: "op-1" }));
  unsent.keep(ME, THREAD, unsentEntry({ optimisticId: "tmp_saved_op-1", threadId: THREAD, payload: { text: "x" } }, { op: "op-1" }));
  assert.deepEqual(unsent.list(ME, THREAD).filter((entry) => entry.op === "op-1").map((entry) => entry.id), ["tmp_saved_op-1"]);
  assert.equal(unsent.drop(ME, THREAD, "tmp_saved_op-1"), true);
  assert.equal(unsent.drop(ME, THREAD, "absent"), true);
  assert.deepEqual(unsent.list(ME, OTHER), []);
});

test("what is kept: words, reply, GIF and file names, and a GIF or text message is sent again as it was", () => {
  const form = new FormData();
  form.append("threadId", "2");
  form.append("text", "look");
  form.append("replyToMessageId", "229");
  form.append("gif", JSON.stringify({ url: "https://media.tenor.com/x.gif", provider: "tenor", providerId: "x" }));
  const entry = unsentEntry(
    { optimisticId: "tmp_9", threadId: THREAD, payload: form, files: [], row: { createdAt: "2026-10-06T18:02:56.000Z", meta: { replyToName: "mr.jj", replyToSnippet: "hello" } } },
    { outcome: "refused", reason: "That GIF couldn’t be sent. Try another." },
  );
  assert.deepEqual(entry.replyTo, { messageId: "229", name: "mr.jj", snippet: "hello" });
  assert.equal(entry.gif.provider, "tenor");
  const row = unsentRow(entry, ME);
  assert.equal(row.failLabel, "Not sent · That GIF couldn’t be sent. Try another. Tap to try again");
  assert.equal(row.meta.attachments[0].type, "gif");
  assert.equal(row.meta.replyToMessageId, "229");
  const again = unsentPayload(entry);
  assert.equal(again.get("gif"), form.get("gif"));
  assert.equal(again.get("replyToMessageId"), "229");
  assert.deepEqual(unsentPayload(unsentEntry({ optimisticId: "t", threadId: THREAD, payload: { threadId: THREAD, text: "hi" } })), { threadId: THREAD, text: "hi" });
  // Held back behind an earlier one: its old reason is not kept.
  assert.equal(unsentRow(unsentEntry({ optimisticId: "b", threadId: THREAD, payload: { text: "b" } }, { outcome: "blocked", reason: "An earlier message is still waiting." }), ME).failLabel, "Not sent · Tap to try again");
  // Its operation gone from the journal: read and delete only.
  const gone = unsentRow(unsentEntry({ optimisticId: "g", threadId: THREAD, payload: { text: "g" } }, { reason: "Refused.", op: "op-9" }), ME, { retry: false });
  assert.equal(gone.failLabel, "Not sent · Refused.");
  assert.equal(gone.failRetry, false);
});

// F-MW1 (8B media window, A16 on 301af7af, runs/mw1/09-f-mw1-dup-ab.json): a text
// sent by a real tap showed two pending rows for about a second ("tmp_…" and
// the journal's "tmp_saved_…"); the same text sent by a script click showed
// one. A real tap renders inside its own event: the journal's new row is
// written (prepare) and the recovery effect runs before the job is queued, so
// the effect took this screen's own new submission for one left by an earlier
// session. The server stored one copy either way.
test("a text sent by a real tap is one row while it is saved: the recovery effect leaves this screen's own new submission alone", async () => {
  const device = phone();
  const screen = messages(device.launch());
  await screen.open(THREAD, HISTORY);
  const text = "[8B test] MW dup tap 232746";
  const whileSaving = [];
  await screen.send(THREAD, text, [], {
    whileSaving: async ({ leftover, rows }) => {
      await leftover();
      whileSaving.push(rows().filter((row) => row.body === text).map((row) => String(row.id).replace(/\d+$/, "N")));
    },
  });
  assert.deepEqual(whileSaving, [["tmp_N"]], "one row, never a tmp_saved_ copy beside it");
  assert.deepEqual(states(screen, text), ["sent"]);
  assert.equal(device.server.posts.length, 1);
  assert.equal(device.server.copies(text).length, 1);
  assert.deepEqual(device.keys(), []);
});

test("a kept refusal retried by a real tap is one row while its new submission is saved", async () => {
  const device = phone();
  const screen = messages(device.launch());
  await screen.open(THREAD, HISTORY);
  device.server.refuse(() => answered(413, { message: "File too large" }));
  await screen.send(THREAD, CUE);
  assert.deepEqual(states(screen, CUE), [REFUSED]);
  device.server.refuse(null);
  const whileSaving = [];
  assert.equal(await screen.tap(idOf(screen, CUE), {
    whileSaving: async ({ leftover, rows }) => {
      await leftover();
      whileSaving.push(rows().filter((row) => row.body === CUE).length);
    },
  }), true);
  assert.deepEqual(whileSaving, [1]);
  assert.deepEqual(states(screen, CUE), ["sent"]);
  assert.equal(device.server.copies(CUE).length, 1);
});

// ── The wiring lives inside the component; these stop a later edit quietly
// undoing it. ────────────────────────────────────────────────────────────────

const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const between = (from, to) => {
  const start = section.indexOf(from);
  assert.ok(start > 0, `${from} is where this file says it is`);
  return section.slice(start, section.indexOf(to, start));
};
const deliver = between("const deliverQueuedMessage = useCallback(", "deliverJobRef.current = deliverQueuedMessage;");
const restore = between("useLayoutEffect(() => {\n    rememberedThreadRef.current = null;", "}, [activeMode, selectedThreadId]);");
const loadThread = between("const loadThread = useCallback(async (", "}, []);");
const leftover = between("const savedSubmissions = activeMode === \"main\" ? mainSubmissions.saved : [];", "}, [savedSubmissionsKey, selectedThreadId]);");
const adopt = between("adoptUnsentSendsRef.current = (threadId) => {", "const savedSubmissions");
const retry = between("const retryFailedMainMessage = useCallback(", "const deleteFailedMainMessage = useCallback(");
const remove = between("const deleteFailedMainMessage = useCallback(", "adoptUnsentSendsRef.current = (threadId) => {");
const reconcile = between("const reconcileSends = useCallback(", "reconcileSendsRef.current = reconcileSends;");

test("a full load and a conversation coming back from memory both give back its sends' rows", () => {
  assert.match(section, /const liveSendJobs = \(\) => \[\.\.\.sendQueuesRef\.current\.jobs\(\), \.\.\.failedSendsRef\.current\.values\(\)\];/);
  assert.match(loadThread, /\.\.\.liveSendRows\(liveSendJobs\(\), threadId\),\s*\.\.\.prev\.filter\(\(row\) => \(row\.pending \|\| row\.failed\)/);
  assert.match(restore, /adoptUnsentSendsRef\.current\?\.\(selectedThreadId\);\s*if \(loadedThreadRef\.current === String\(selectedThreadId\)\) return;/);
  assert.match(restore, /setMessages\(mergeById\(\[\.\.\.remembered, \.\.\.liveSendRows\(liveSendJobs\(\), selectedThreadId\)\]\)\);/);
  assert.doesNotMatch(restore, /setMessages\(remembered\);/);
  assert.match(section, /for \(const job of jobs\) if \(String\(job\.optimisticId\) === String\(row\.id\)\) job\.row = row;\s*\}\s*\}, \[messages\]\);/);
  assert.match(section, /enqueueMainMessage\(\{ optimisticId, threadId: selectedThreadId, payload, files: pendingFiles, row, actions \}\);/);
});

test("a stop reads the journal before releasing it, and keeps a Not sent message past the screen", () => {
  assert.match(deliver, /const saved = stopped \? job\.actions\.get\?\.\(\) : null;\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*const released = job\.actions\.clear\(\);/);
  assert.match(deliver, /const refused = stopped\.outcome === "refused";/);
  assert.match(deliver, /const op = released \? null : saved\?\.id \|\| null;/);
  assert.match(deliver, /const failed = \{ \.\.\.job, started: false, recovering: !released, refused, op, outcome: stopped\.outcome, row: job\.row && \{ \.\.\.job\.row, \.\.\.stop \} \};/);
  assert.match(deliver, /if \(refused && job\.owned\(\)\) unsentSends\.keep\(user\?\.id, job\.threadId, unsentEntry\(failed, \{ outcome: stopped\.outcome, reason: stopped\.reason, op \}\)\);/);
});

test("a Not sent message is never posted by itself: there is no slot to free, and the recovery leaves it alone", () => {
  // Each submission has its own journal entry: nothing is posted to free a
  // conversation, and a slot still taken is the submission's own request.
  assert.doesNotMatch(section, /resolveHeldSlot/);
  assert.match(deliver, /if \(decision\.action === "stop" \|\| decision\.action === "slot-taken"\) \{/);
  assert.match(leftover, /const keptOps = new Set\(unsentSends\.list\(user\.id, selectedThreadId\)\.map\(\(entry\) => entry\.op\)\.filter\(Boolean\)\);/);
  assert.match(leftover, /if \(keptOps\.has\(String\(row\.id\)\) \|\| preparingScopesRef\.current\.has\(scope\) \|\| sendQueuesRef\.current\.has\(owned\) \|\| \[\.\.\.failedSendsRef\.current\.values\(\)\]\.some\(owned\)\) continue;/);
  assert.match(adopt, /const recovering = Boolean\(scope\);/);
  assert.match(adopt, /recovering, refused: true, op: entry\.op, final: Boolean\(removing\) \|\| gone \|\| entry\.files\.length > 0,/);
  assert.match(leftover, /if \(row\.state === "failed"\) \{[\s\S]*?unsentSends\.keep\(user\.id, selectedThreadId,[\s\S]*?actions\.clear\(\);\s*adoptUnsentSendsRef\.current\?\.\(selectedThreadId\);/);
  assert.match(leftover, /recovering: true, op: row\.id, row: shown,/);
});

test("a run whose operation another run settled says nothing of its own", () => {
  assert.match(deliver, /if \(decision\.action === "gone"\) \{\s*(\/\/[^\n]*\n\s*)*setMessages\(\(prev\) => prev\.filter\(\(row\) => String\(row\.id\) !== String\(job\.optimisticId\)\)\);\s*if \(sameThread\(\)\) \{\s*adoptUnsentSendsRef\.current\?\.\(job\.threadId\);\s*void loadThread\(/);
});

test("a tap retries and forgets the kept copy; a row without its files has no tap", () => {
  assert.match(retry, /if \(!job \|\| job\.final\) return;/);
  assert.match(retry, /if \(job\.refused\) unsentSends\.drop\(user\?\.id, job\.threadId, message\.id\);/);
  assert.match(section, /\{message\.failed && message\.failRetry === false \? \(\s*(\/\/[^\n]*\n\s*)*<span className="main-chat-row-failed is-final">\{message\.failLabel\}<\/span>/);
  assert.match(reconcile, /if \(job\.refused\) unsentSends\.drop\(user\?\.id, job\.threadId, job\.optimisticId\);/);
});

test("a stopped message is deleted by one action: nothing is sent, and one the journal holds is cancelled on the server first", () => {
  assert.match(section, /canDelete=\{mine && !message\.pending\}/);
  assert.match(section, /deleteLabel=\{message\.failed \? \(message\.failUnknown \? "Remove from this phone" : "Delete message"\) : "Unsend for everyone"\}/);
  assert.match(section, /onConfirmDelete=\{\(\) => \(message\.failed \? void deleteFailedMainMessage\(message\) : void unsendMainMessage\(message\)\)\}/);
  assert.match(remove, /if \(!job\?\.recovering \|\| typeof job\.actions\?\.remove !== "function"\) \{\s*forget\(\);\s*dropRow\(\);\s*return;\s*\}/);
  assert.match(remove, /try \{\s*outcome = await job\.actions\.remove\(\{ validateResult: result => \{\s*heldOutcome = mainMessageHeldReceipt\([\s\S]+?\}\s*\}\);\s*\} catch \(error\)/);
  assert.match(remove, /unsentSends\.drop\(user\?\.id, job\?\.threadId \?\? message\.threadId, id\);/);
  assert.doesNotMatch(remove, /submit|retry\(|axios/, "deleting never sends");
  // There is no second action for the same thing.
  assert.doesNotMatch(section, /removeFailedMainMessage/);
});

test("a submission being saved is this screen's own: marked before its journal row, unmarked once queued or refused", () => {
  const sendBlock = between("const sendMainMessage = useCallback(async () => {", "// After a restart the journal still has a message's words");
  assert.match(sendBlock, /preparingScopesRef\.current\.add\(actions\.scope\);\s*try \{\s*await actions\.prepare\(payload\);\s*\} catch \(error\) \{[^}]*?toast\.error\([^\n]*\n\s*preparingScopesRef\.current\.delete\(actions\.scope\);\s*return;/);
  assert.match(sendBlock, /enqueueMainMessage\(\{ optimisticId, threadId: selectedThreadId, payload, files: pendingFiles, row, actions \}\);\s*preparingScopesRef\.current\.delete\(actions\.scope\);/);
  assert.match(retry, /preparingScopesRef\.current\.add\(fresh\.scope\);\s*try \{\s*await fresh\.prepare\(job\.payload\);\s*\} catch \(error\) \{\s*toast\.error\([^\n]*\n\s*preparingScopesRef\.current\.delete\(fresh\.scope\);\s*return;/);
  assert.match(retry, /owned: recoveryOwner\(user\?\.id\), row: job\.row && \{ \.\.\.job\.row, \.\.\.retried \},\s*\}\);\s*preparingScopesRef\.current\.delete\(actions\.scope\);/);
});
