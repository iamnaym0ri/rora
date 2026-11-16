// Release 2.2.19g (owner brief B3): Verse assembly reports its progress as it happens.
//
// The client sends an `assemblyId` with POST /verses/generate and reads GET /verses/generate/progress/:assemblyId
// about once a second. Each step carries one plain sentence about what is being done for THIS Verse (its name,
// the kind just chosen, the layout and finish, the sections being written, the pictures being placed), and the
// run carries a health the screen's overall bar shows: ok, slow, retrying or failed.
//
// Kept in memory: the API runs one instance (Railway numReplicas unset = 1), and progress is a courtesy, never
// a record. A report that is missing costs the person the paced clock they had before, never their Verse. An
// entry lives until 10 minutes after its assembly ends. Only the account that started an assembly can read it;
// anyone else, and any id this instance has not seen, gets 404 { code: "assembly_unknown" }.
//
// Nothing here may say how the work is done: no model names, ids, internal step names or error codes.
export const ASSEMBLY_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;
export const ASSEMBLY_STEP = Object.freeze({
  UNDERSTANDING: "understanding",
  CHOOSING: "choosing",
  DESIGNING: "designing",
  WRITING: "writing",
  BUILDING: "building",
  ATTACHING: "attaching",
  FINISHING: "finishing",
});
const ORDER = Object.freeze(Object.values(ASSEMBLY_STEP));
export const STEP_STATE = Object.freeze({
  PENDING: "pending", ACTIVE: "active", RETRYING: "retrying", DONE: "done", FAILED: "failed", SKIPPED: "skipped",
});
export const ASSEMBLY_HEALTH = Object.freeze({ OK: "ok", SLOW: "slow", RETRYING: "retrying", FAILED: "failed" });

export const RETRY_NOTICE = "One step didn't come back right, so Rora is trying it again.";
export const SLOW_NOTICE = "This step is taking longer than usual. Rora is still working on it.";
const KEEP_AFTER_END_MS = 10 * 60 * 1000;
const KEEP_UNENDED_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 2000;
// How long a step may run before the run reads as slow. The model steps are measured at about 5-25 s.
const SLOW_AFTER_MS = Object.freeze({
  understanding: 30_000, choosing: 30_000, designing: 40_000, writing: 45_000,
  building: 30_000, attaching: 30_000, finishing: 20_000,
});
// A retry notice stays up until the step it belongs to finishes, or this long at most.
const RETRY_NOTICE_MS = 20_000;

const entries = new Map();

const keyOf = (userId, assemblyId) => `${String(userId)}:${String(assemblyId)}`;

export function isAssemblyId(value) {
  return typeof value === "string" && ASSEMBLY_ID_PATTERN.test(value);
}

function sweep(now) {
  for (const [key, entry] of entries) {
    const age = entry.endedAt ? now - entry.endedAt : now - entry.createdAt;
    if (age > (entry.endedAt ? KEEP_AFTER_END_MS : KEEP_UNENDED_MS)) entries.delete(key);
  }
  if (entries.size <= MAX_ENTRIES) return;
  const oldest = [...entries.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt);
  for (const [key] of oldest.slice(0, entries.size - MAX_ENTRIES)) entries.delete(key);
}

const NOOP_TRACKER = Object.freeze({
  live: false,
  begin() {}, update() {}, done() {}, retrying() {}, fail() {}, skip() {}, end() {}, current: () => null,
});

/**
 * Start tracking one assembly. An absent or malformed id gives a tracker that does nothing, so callers never
 * branch on whether progress is being reported.
 */
export function createAssemblyTracker({ userId, assemblyId, hasImages = false, now = Date.now } = {}) {
  if (!userId || !isAssemblyId(assemblyId)) return NOOP_TRACKER;
  const at = now();
  sweep(at);
  const steps = new Map(ORDER
    .filter((key) => hasImages || key !== ASSEMBLY_STEP.ATTACHING)
    .map((key) => [key, { key, state: STEP_STATE.PENDING, startedAt: null, detail: null }]));
  const entry = { userId: String(userId), assemblyId, createdAt: at, endedAt: null, failed: false, retryAt: null,
    retryStep: null, steps };
  entries.set(keyOf(userId, assemblyId), entry);

  const step = (key) => entry.steps.get(key) || null;
  const settle = (key, state, detail) => {
    const s = step(key);
    if (!s) return;
    s.state = state;
    if (!s.startedAt) s.startedAt = now();
    if (typeof detail === "string" && detail.trim()) s.detail = detail.trim();
    if (entry.retryStep === key && state !== STEP_STATE.RETRYING) { entry.retryStep = null; entry.retryAt = null; }
  };

  return Object.freeze({
    live: true,
    begin(key, detail) {
      const s = step(key);
      if (!s || s.state === STEP_STATE.DONE || s.state === STEP_STATE.FAILED) return;
      s.state = STEP_STATE.ACTIVE;
      s.startedAt = s.startedAt || now();
      if (typeof detail === "string" && detail.trim()) s.detail = detail.trim();
    },
    update(key, detail) {
      const s = step(key);
      if (s && typeof detail === "string" && detail.trim()) s.detail = detail.trim();
    },
    done(key, detail) { settle(key, STEP_STATE.DONE, detail); },
    skip(key) { settle(key, STEP_STATE.SKIPPED); },
    retrying(key) {
      const s = step(key);
      if (!s || s.state === STEP_STATE.DONE || s.state === STEP_STATE.FAILED) return;
      s.state = STEP_STATE.RETRYING;
      s.startedAt = s.startedAt || now();
      entry.retryStep = key;
      entry.retryAt = now();
    },
    fail(key, detail) {
      const target = step(key) || [...entry.steps.values()].find((s) =>
        s.state === STEP_STATE.ACTIVE || s.state === STEP_STATE.RETRYING) || null;
      if (target) settle(target.key, STEP_STATE.FAILED, detail);
      entry.failed = true;
      entry.endedAt = entry.endedAt || now();
    },
    end({ ok = true } = {}) {
      if (!ok) entry.failed = true;
      entry.endedAt = entry.endedAt || now();
    },
    /** The step that is running now, for a failure that does not know its own step. */
    current() {
      const running = [...entry.steps.values()].find((s) =>
        s.state === STEP_STATE.ACTIVE || s.state === STEP_STATE.RETRYING);
      return running ? running.key : null;
    },
  });
}

/** The report for GET /verses/generate/progress/:assemblyId, or null when this account has no such assembly. */
export function readAssemblyProgress({ userId, assemblyId, now = Date.now } = {}) {
  if (!userId || !isAssemblyId(assemblyId)) return null;
  const entry = entries.get(keyOf(userId, assemblyId));
  if (!entry || entry.userId !== String(userId)) return null;
  const at = now();
  const steps = [...entry.steps.values()].map((s) => ({
    key: s.key, state: s.state, startedAt: s.startedAt, detail: s.detail,
  }));
  const running = steps.find((s) => s.state === STEP_STATE.ACTIVE || s.state === STEP_STATE.RETRYING) || null;
  const retryLive = entry.retryStep && entry.retryAt && at - entry.retryAt < RETRY_NOTICE_MS
    && steps.some((s) => s.key === entry.retryStep && s.state === STEP_STATE.RETRYING);
  const slow = !entry.endedAt && running && running.startedAt
    && at - running.startedAt > (SLOW_AFTER_MS[running.key] || 30_000);
  let health = ASSEMBLY_HEALTH.OK;
  let notice = null;
  if (entry.failed) health = ASSEMBLY_HEALTH.FAILED;
  else if (retryLive) { health = ASSEMBLY_HEALTH.RETRYING; notice = RETRY_NOTICE; }
  else if (slow) { health = ASSEMBLY_HEALTH.SLOW; notice = SLOW_NOTICE; }
  return { assemblyId: entry.assemblyId, health, notice, steps };
}

/** Test seam: forget every assembly. */
export function __resetAssemblyProgress() {
  entries.clear();
}

// The Core retries a provably-unbilled provider failure on its own (intelligenceArch/execute.mjs). It reports
// that through its invocation observer; this maps the call's role to the step the person sees.
const STEP_BY_CALL_ROLE = Object.freeze({
  recipe: ASSEMBLY_STEP.UNDERSTANDING,
  structure: ASSEMBLY_STEP.DESIGNING,
  overrides: ASSEMBLY_STEP.DESIGNING,
  framing: ASSEMBLY_STEP.WRITING,
});
export function stepForCallRole(callRole) {
  return STEP_BY_CALL_ROLE[callRole] || null;
}

// ------------------------------------------------------------- sentences ---
// One plain sentence each, written for the person, about their Verse. `name` is the name they typed.

const quoteList = (labels) => {
  const named = labels.filter(Boolean).map((label) => String(label).trim()).filter(Boolean);
  if (named.length <= 1) return named.join("");
  return `${named.slice(0, -1).join(", ")} and ${named.at(-1)}`;
};
const article = (word) => (/^[aeiou]/i.test(String(word || "")) ? "an" : "a");

export const PROGRESS_SENTENCE = Object.freeze({
  understanding: (name) => `Reading your description to work out what ${name} is for and who it's for.`,
  understood: (name) => `Understood what ${name} is for.`,
  choosing: () => "Matching it to what Rora can build: a reading archive, a gallery or a community.",
  chose: (name, kindLabel, kindNoun) => (kindNoun
    ? `${name} will be ${article(kindLabel)} ${kindLabel}: ${kindNoun}.`
    : `${name} will be ${article(kindLabel)} ${kindLabel}.`),
  designing: (name, kindLabel) => `Choosing a layout, type and colours for ${name} as ${article(kindLabel)} ${kindLabel}.`,
  designingWith: (name, layoutLabel, finishLabel) =>
    `Setting up the ${layoutLabel} layout with the ${finishLabel} look for ${name}, and checking it stays easy to read.`,
  designed: (layoutLabel, finishLabel) => `Chose the ${layoutLabel} layout with the ${finishLabel} look.`,
  writing: (name, sectionNoun) => (sectionNoun
    ? `Writing ${name}'s introduction and naming the ${sectionNoun} it starts with.`
    : `Writing ${name}'s introduction and tagline.`),
  wrote: (labels, sectionNoun) => (labels.length
    ? `Wrote the introduction and ${labels.length} ${sectionNoun || "sections"}: ${quoteList(labels)}.`
    : "Wrote the introduction and tagline."),
  building: (name, slug) => (slug ? `Putting ${name} together at /verse/${slug}.` : `Putting ${name} together.`),
  built: (name) => `Built ${name}.`,
  attaching: (slots) => `Placing your ${quoteList(slots)}.`,
  attached: (slots) => `Placed your ${quoteList(slots)}.`,
  finishing: (name) => `Making sure ${name} is ready to open.`,
  finished: (name) => `${name} is ready.`,
});
