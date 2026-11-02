import { unusableFileError, unusableFileMessage } from '../../../platform/mediaRefusal.js';
import { EDIT_REFUSED_NOTICE } from "../../../main/contracts/editOutcome.js";
import { serviceFailureText } from '../../../api/servicePresentation.js';

// The About surface is now Curator (owner direction §4.1). `about` remains a
// ONE-WAY compatibility INPUT so saved deep links keep working; it is never
// written back, so every new URL Reader produces is canonical.
const SECTIONS = new Set(["archive", "saved", "references", "curator", "archived"]);
const LEGACY_SECTION_ALIASES = Object.freeze({ about: "curator" });

export function canonicalReaderSection(raw) {
  const value = String(raw || "").trim().toLowerCase();
  if (SECTIONS.has(value)) return value;
  return LEGACY_SECTION_ALIASES[value] || null;
}

// Plain-language copy for every failure Reader can actually receive. The server
// answers with a machine `code` plus an internal sentence; the reading room
// never shows a code, a policy name, a CAS/idempotency term, or a raw driver
// error, so the copy is owned here and looked up by code, then by status.
const ERROR_BY_CODE = {
  READER_NOT_FOUND: "This archive is not available.",
  READER_WORK_NOT_FOUND: "That work is not available.",
  READER_FORBIDDEN: "You do not have permission to do that here.",
  READER_STALE_WRITE: "This work changed somewhere else. Your draft is still here — reopen the work to see the current version.",
  READER_IDEMPOTENCY_MISMATCH: "This change was already sent with different content. Reopen the work and try again.",
  READER_CURSOR_INVALID: "That page of results expired. Reload the archive to continue.",
  READER_LIFECYCLE_INVALID: "That part of the archive is not available.",
  READER_MUTATION_INVALID: "That change is not supported here.",
  READER_METADATA_INVALID: "Some details of this work could not be saved. Check the title, topic, and references.",
  READER_VISIBILITY_INVALID: "Choose Public, Members, or Private for this work.",
  READER_BODY_INVALID: "The body of this work is too long.",
  READER_RESOURCE_INVALID: "One of the attached references is no longer available. Detach it and try again.",
  READER_IDEMPOTENCY_KEY_INVALID: "That change could not be sent. Try again.",
  READER_STALE_COORDINATE_INVALID: "That change could not be sent. Reopen the work and try again.",
  READER_INTERNAL_ERROR: "Something went wrong on our side. Try again in a moment.",
  RATE_LIMITED: "That was a lot of changes at once. Wait a moment and try again.",
  // The publication gate refused the text (a 422, nothing written); the draft
  // stays open with it, so the person can change it and try again.
  content_refused: EDIT_REFUSED_NOTICE,
};

const ERROR_BY_STATUS = {
  400: "That request could not be accepted. Check the details and try again.",
  401: "Your session ended. Sign in again to continue.",
  403: "You do not have permission to do that here.",
  404: "That is not available.",
  409: "This changed somewhere else. Your draft is still here — reload to see the current version.",
  413: "That content is too large to save.",
  429: "That was a lot of changes at once. Wait a moment and try again.",
};

// A server sentence is only reused when it reads like product copy. Anything
// that leaks a symbol, an identifier, a stack, or an internal vocabulary word
// is dropped in favour of the curated line above.
const UNSAFE_MESSAGE = /(sql|postgres|supabase|rpc|constraint|null|undefined|exception|stack|token|cas\b|idempot|cursor|coordinate|policy|schema|column|relation|function|_v1|\bat\b\s+\w+\.\w+|[{}[\]<>$;]|\bhttps?:)/i;

export function isSafeServerMessage(value) {
  const text = String(value ?? "").trim();
  if (!text || text.length > 160) return false;
  if (UNSAFE_MESSAGE.test(text)) return false;
  // Real copy is a sentence, not an identifier.
  return /^[A-Z0-9][^\n\r\t]*[.!?]?$/.test(text) && /\s/.test(text);
}

export function readerErrorMessage(err, fallback = "Something went wrong. Try again.") {
  if (err?.code === "ERR_CANCELED") return "";
  if (unusableFileError(err)) return unusableFileMessage(err.response.data.code);
  const service = serviceFailureText(err, null);
  if (service) return service;
  const data = err?.response?.data || null;
  const code = String(data?.code || "").trim();
  if (code && ERROR_BY_CODE[code]) return ERROR_BY_CODE[code];
  const status = Number(err?.response?.status || 0);
  if (status >= 500) return "Something went wrong on our side. Try again in a moment.";
  if (ERROR_BY_STATUS[status]) return ERROR_BY_STATUS[status];
  if (isSafeServerMessage(data?.error)) return String(data.error).trim();
  if (!err?.response && (err?.code === "ERR_NETWORK" || /network/i.test(String(err?.message || "")))) {
    return "The archive could not be reached. Check your connection and try again.";
  }
  return fallback;
}

// One truthful description of an asynchronous Reader dependency. Loading is
// never empty, and a failed refresh over known content is "stale", not "empty".
export function readerDependencyState({ loading, loaded, error, count }) {
  if (error && !loaded) return "failed";
  if (error && loaded) return count > 0 ? "stale" : "stale-empty";
  if (loading && !loaded) return "loading";
  if (loading) return count > 0 ? "refreshing" : "loading";
  if (!loaded) return "loading";
  return count > 0 ? "ready" : "empty";
}

export function createReaderRequestCoordinator(createController = () => new AbortController()) {
  let generation = 0;
  let controller = null;
  return {
    begin() {
      controller?.abort();
      controller = createController();
      generation += 1;
      return { generation, controller, signal: controller.signal };
    },
    isCurrent(ticket) {
      return Boolean(ticket && ticket.generation === generation && ticket.controller === controller && !ticket.signal.aborted);
    },
    abort() {
      controller?.abort();
    },
    generation() {
      return generation;
    },
  };
}

export function parseReaderUrl(search = "") {
  const params = new URLSearchParams(String(search || ""));
  const rawSection = String(params.get("section") || "archive").trim().toLowerCase();
  const rawTopic = String(params.get("topic") || "all").trim().toLowerCase();
  const rawWork = String(params.get("work") || params.get("focusPostId") || "").trim();
  const section = canonicalReaderSection(rawSection);
  return {
    section: section || "archive",
    topic: /^[a-z0-9][a-z0-9-]{0,79}$/.test(rawTopic) ? rawTopic : "all",
    workId: /^[1-9][0-9]*$/.test(rawWork) ? rawWork : null,
    invalid: (!section && params.has("section"))
      || (rawTopic !== "all" && !/^[a-z0-9][a-z0-9-]{0,79}$/.test(rawTopic))
      || (rawWork !== "" && !/^[1-9][0-9]*$/.test(rawWork)),
  };
}

export function writeReaderUrl(currentUrl, state) {
  const url = new URL(String(currentUrl), "https://rora.invalid");
  // Writes are always canonical: a legacy `about` that arrived on the way in
  // leaves as `curator`, so the alias never propagates into newly saved links.
  const section = canonicalReaderSection(state?.section) || "archive";
  const topic = /^[a-z0-9][a-z0-9-]{0,79}$/.test(String(state?.topic || "")) ? String(state.topic) : "all";
  const workId = /^[1-9][0-9]*$/.test(String(state?.workId || "")) ? String(state.workId) : null;
  url.searchParams.set("section", section);
  if (topic === "all") url.searchParams.delete("topic");
  else url.searchParams.set("topic", topic);
  if (workId) url.searchParams.set("work", workId);
  else url.searchParams.delete("work");
  // Retire the historical share coordinate once Reader owns the deep-open.
  url.searchParams.delete("focusPostId");
  return `${url.pathname}${url.search}${url.hash}`;
}

// A self-Verse seals the browser Back button: `verseNav` parks a guard entry on
// the history stack and re-parks it on every unstamped `popstate`, so the only
// way out of a Verse is the Command Panel. A recipe that owns real in-Verse
// history stamps its own entries so the guard lets them through and reproduces
// them itself — the same contract Channel Hub uses for floor/channel history.
// Without the stamp, a Reader Back press is absorbed by the seal and the
// forward stack is destroyed.
export const READER_HISTORY_STATE_KEY = "__readerSemanticV1";

// The router also keeps bookkeeping inside `history.state` (`idx` for the
// position in the stack, `key` for the entry identity). Reader writes history
// directly, so copying that object verbatim would leave two entries claiming
// one index. A pushed entry therefore takes the next index and a fresh key; a
// replaced entry keeps the current one. Both carry the Reader stamp.
export function nextHistoryState(current, replace) {
  const base = current && typeof current === "object" ? { ...current } : {};
  if (!replace) {
    if (typeof base.idx === "number") base.idx += 1;
    if ("key" in base) base.key = Math.random().toString(36).slice(2, 10);
  }
  base[READER_HISTORY_STATE_KEY] = true;
  return base;
}

export function isReaderHistoryState(state) {
  return Boolean(state && typeof state === "object" && state[READER_HISTORY_STATE_KEY] === true);
}

export function mergeReaderPages(current, incoming) {
  const byId = new Map();
  for (const work of [...(current || []), ...(incoming || [])]) {
    if (work?.id) byId.set(String(work.id), work);
  }
  return [...byId.values()];
}

export function deriveReaderSetupState({ tasks, description, works, resources, shareCompleted }) {
  const supported = new Set([
    "add-archive-description", "choose-topics", "publish-first-work",
    "add-first-reference", "feature-work", "share-reader",
  ]);
  const active = (works || []).filter((work) => !work?.archivedAt);
  const done = {
    "add-archive-description": Boolean(String(description || "").trim()),
    "choose-topics": active.some((work) => String(work?.topicKey || "").trim() && work.topicKey !== "unfiled"),
    "publish-first-work": active.length > 0,
    "add-first-reference": (resources || []).some((resource) =>
      resource?.status === "active" && String(resource?.moderationStatus || resource?.moderation_status || "clean") === "clean"
    ),
    "feature-work": active.some((work) => work?.featured === true),
    "share-reader": shareCompleted === true,
  };
  return (Array.isArray(tasks) ? tasks : [])
    .filter((task) => supported.has(String(task?.key || "")))
    .map((task) => ({ ...task, done: done[task.key] === true }));
}

export function draftForWork(work = null) {
  return {
    title: work?.title || "",
    excerpt: work?.excerpt || "",
    body: work?.body || "",
    topic: work?.topic === "Unfiled" ? "" : (work?.topic || ""),
    visibility: work?.visibility || "public",
    sourceLabel: work?.sourceLabel || "",
    resourceIds: Array.isArray(work?.resourceIds) ? work.resourceIds.map(String) : [],
    discussionEnabled: work?.discussionEnabled === true,
    // The private stage keeps its Resource Core id when Publish consumes it.
    workFile: null,
    workFileStage: null,
    workFileError: "",
    workFileNote: "",
  };
}

export function draftFingerprint(value) {
  const draft = value || {};
  const file = draft.workFile;
  return JSON.stringify({
    title: String(draft.title || ""), excerpt: String(draft.excerpt || ""), body: String(draft.body || ""),
    topic: String(draft.topic || ""), visibility: String(draft.visibility || "public"),
    sourceLabel: String(draft.sourceLabel || ""),
    resourceIds: [...(draft.resourceIds || [])].map(String).sort(),
    discussionEnabled: draft.discussionEnabled === true,
    // File objects are not JSON-serializable. These stable browser-provided
    // coordinates make selecting/removing a work file participate in the same
    // dirty-draft guard as every text field without persisting its bytes.
    workFileRefusal: draft.workFileRefusal || null,
    workFileOperation: draft.workFileStage?.operationId || null,
    workFile: file ? {
      name: String(file.name || ""),
      type: String(file.type || ""),
      size: Number(file.size) || 0,
      lastModified: Number(file.lastModified) || 0,
    } : null,
  });
}

export function readerArchiveShareUrl(currentUrl) {
  const parsed = new URL(currentUrl, "http://reader.local");
  parsed.search = "";
  parsed.hash = "";
  return `${parsed.pathname}`;
}

export function readerPresenceCopy(presence) {
  const total = Math.max(0, Number(presence?.total) || 0);
  const names = (Array.isArray(presence?.members) ? presence.members : [])
    .map((member) => String(member?.displayName || "").trim())
    .filter(Boolean)
    .slice(0, 2);
  if (!total || !names.length) return total ? `${total} actively viewing` : "";
  const others = Math.max(0, total - names.length);
  const named = names.length === 1 ? names[0] : `${names[0]}, ${names[1]}`;
  return others > 0
    ? `${named} and ${others} other${others === 1 ? "" : "s"} actively viewing`
    : `${named} actively viewing`;
}
