// Discovery Loop — Phase 4A frontend signal contract.
// ----------------------------------------------------------------------------
// 1. Behavioral tests of the pure emitter module (discoveryLoopSignals.js)
//    under plain node with a fake axios: throttling (no spam), dwell clamping
//    + minimum threshold, fire-and-forget error swallowing, no-op without a
//    verseId, no client-owned weight/score in any payload, suppression fetch
//    resilience.
// 2. Source-level assertions that the block wires the approved emit points
//    (open_detail, dwell with unmount cleanup, tag_filter, prompt_open, share,
//    resource_open after successful open, viewer-scoped hide/not-interested)
//    and nothing else (no impressions firehose, no vector/profile endpoint).
// 3. Copy audit: the new signal surface adds NO adaptive/personalized copy.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const R = (p) => resolve(__dirname, p);

const {
  createSignalEmitter, fetchViewerSuppressions, clampDwellMs, suppressionKey,
  signalEndpoint, suppressionsEndpoint, SIGNAL_THROTTLE_MS, DWELL_MIN_MS, DWELL_MAX_MS,
} = await import(R("../../rora-frontend/src/blocks/features/discovery-loop/discoveryLoopSignals.js"));

const blockSrc = readFileSync(R("../../rora-frontend/src/blocks/features/discoveryLoopBlock.jsx"), "utf8");
const detailSrc = readFileSync(R("../../rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopDetail.jsx"), "utf8");
const signalsSrc = readFileSync(R("../../rora-frontend/src/blocks/features/discovery-loop/discoveryLoopSignals.js"), "utf8");

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, cond) {
  if (cond) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}`); }
}
function has(label, source, ...needles) {
  assert(label, needles.every((n) => source.includes(n)));
}
function not(label, source, ...needles) {
  assert(label, needles.every((n) => !source.includes(n)));
}

function makeFakeAxios() {
  const calls = [];
  return {
    calls,
    post(url, payload) {
      calls.push({ url, payload });
      return Promise.resolve({ data: { ok: true, recorded: true } });
    },
    get() {
      return Promise.resolve({ data: { ok: true, suppressions: [{ targetType: "post", targetId: "5", kind: "hide" }] } });
    },
  };
}

// ─── Emitter behavior ────────────────────────────────────────────────────────
{
  let t = 1000;
  const now = () => t;
  const axios = makeFakeAxios();
  const em = createSignalEmitter({ axios, verseId: 42, verseType: "self_verse", now });

  assert("emitter enabled with a verseId", em.enabled === true);

  assert("open_detail emits once", em.openDetail("10") === true);
  assert("open_detail throttled for the same post", em.openDetail("10") === false);
  t += SIGNAL_THROTTLE_MS.open_detail;
  assert("open_detail re-emits after the throttle window", em.openDetail("10") === true);
  assert("different post is not throttled", em.openDetail("11") === true);

  assert("dwell below threshold dropped", em.dwell("10", DWELL_MIN_MS - 1) === false);
  assert("dwell above threshold emits", em.dwell("10", 8000) === true);
  const dwellCall = axios.calls.find((c) => c.payload.eventType === "dwell");
  assert("dwell payload carries clamped dwellMs", dwellCall && dwellCall.payload.dwellMs === 8000);
  assert("dwell clamps to max", clampDwellMs(DWELL_MAX_MS * 10) === DWELL_MAX_MS);
  assert("clampDwellMs drops sub-threshold", clampDwellMs(10) === null);

  t += 60000;
  assert("tag_filter emits", em.tagFilter("neon") === true);
  assert("prompt_open emits", em.promptOpen("night-drive") === true);
  assert("share post emits", em.sharePost("10") === true);
  assert("share loop emits", em.shareLoop() === true);
  assert("resource_open emits", em.resourceOpen("res-1", "10") === true);
  assert("hide emits", em.hide("10") === true);
  assert("not_interested emits", em.notInterested("11") === true);
  assert("unhide emits", em.unhide("10") === true);

  // Payload safety: no client-owned weight/score/profile in ANY emitted payload.
  const badKeys = ["weight", "score", "loopScore", "profile", "vector", "rank", "tasteVector"];
  assert("no payload ever carries weight/score/profile fields",
    axios.calls.every((c) => badKeys.every((k) => !(k in c.payload))));
  assert("every payload targets the self-verse signal endpoint",
    axios.calls.every((c) => c.url === signalEndpoint(42)));
  assert("every payload is event+target shaped",
    axios.calls.every((c) => c.payload.eventType && c.payload.targetType && c.payload.targetId));

  // Fire-and-forget: axios failure must not throw into the UI.
  const throwing = {
    post() { return Promise.reject(new Error("network down")); },
  };
  const em2 = createSignalEmitter({ axios: throwing, verseId: 1, now });
  let threw = false;
  try { em2.openDetail("1"); } catch { threw = true; }
  assert("emitter swallows network failures", threw === false);

  // No-op without a verse instance (predefined contexts never emit).
  const em3 = createSignalEmitter({ axios: makeFakeAxios(), verseId: null, now });
  assert("emitter is a no-op without verseId", em3.enabled === false && em3.openDetail("1") === false);
}

// ─── Suppression fetch resilience ────────────────────────────────────────────
{
  const axios = makeFakeAxios();
  const keys = await fetchViewerSuppressions(axios, 42);
  assert("suppression fetch returns viewer's own keys", keys.has("post:5") && keys.size === 1);
  const failing = { get: () => Promise.reject(new Error("403")) };
  const empty = await fetchViewerSuppressions(failing, 42);
  assert("suppression fetch failure → empty set (visitors, absent tables)", empty.size === 0);
  const none = await fetchViewerSuppressions(null, 42);
  assert("suppression fetch without axios → empty set", none.size === 0);
  assert("suppressionKey shape", suppressionKey("post", 5) === "post:5");
  assert("suppressions endpoint shape", suppressionsEndpoint(42) === "/verses/42/self-verse/signals/suppressions");
}

// ─── Block wiring (source-level) ─────────────────────────────────────────────
has("block imports the signal emitter module", blockSrc,
  'from "./discovery-loop/discoveryLoopSignals.js"',
  "createSignalEmitter", "fetchViewerSuppressions", "suppressionKey");
has("block creates ONE memoized emitter (no render-loop emit)", blockSrc,
  "useMemo(\n    () => createSignalEmitter({ axios, verseId, verseType })");
has("block emits open_detail on tile/detail open", blockSrc, "signalEmitter.openDetail(s.id)");
has("block tracks dwell with an explicit end", blockSrc, "dwellRef", "endDwell");
has("block flushes dwell on unmount", blockSrc, "useEffect(() => endDwell, [endDwell])");
has("block flushes dwell on any detail exit", blockSrc, 'if (view !== "detail") endDwell();');
has("block emits tag_filter on tag selection", blockSrc, "signalEmitter.tagFilter(");
has("block emits prompt_open on prompt pick + banner tune-in", blockSrc, "signalEmitter.promptOpen(");
has("block emits share for post + loop", blockSrc, "signalEmitter.sharePost(", "signalEmitter.shareLoop()");
has("block emits resource_open only after a successful open", blockSrc,
  "signalEmitter.resourceOpen(resource.id");
has("block loads the viewer's own suppressions once", blockSrc, "fetchViewerSuppressions(axios, verseId)");
has("block filters the viewer's own hidden posts (visibleSignals)", blockSrc,
  "const visibleSignals = useMemo(", "suppressedKeys.has(suppressionKey(\"post\", s.id))");
has("block wires viewer-scoped hide / not-interested with undo", blockSrc,
  "suppressSignal", "hideSignal", "notInterestedSignal", "undoSuppression", "signalEmitter.unhide(");
has("hide copy is plain", blockSrc, '"Hidden for you"');
not("block never emits an impression firehose", blockSrc, "impression");

// ─── Detail wiring (source-level) ────────────────────────────────────────────
has("detail exposes Hide / Not interested viewer controls", detailSrc,
  "onHide", "onNotInterested", "> Hide", "Not interested");
has("detail hide controls are documented viewer-scoped", detailSrc, "FOR THIS VIEWER");

// ─── Copy audit — no adaptive/personalized language anywhere new ────────────
// Same discipline as the Phase 3 audit (discoveryLoopFrontendSourceContract):
// comments may DISCUSS the ban, the parking3-required honest denial ("doesn't
// secretly personalize…") may NEGATE it, and the brief-approved plain
// suppression copy ("Hidden for you" / "hidden for you") is allowed. Anything
// affirmative that remains is a failure.
const FORBIDDEN = [
  /for you/i,
  /personali[sz]e/i, /personali[sz]ed/i, /personali[sz]ing/i,
  /adaptive/i,
  /learns? from you/i, /learning your/i,
  /AI feed/i,
  /tailored to you/i,
  /based on your (aesthetic |video )?taste/i,
  /we.ll tune your feed/i,
];
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}
const BANNED_ROOT = /personali[sz]|for you|adaptive|tailored|learns? from you|based on your|ai feed/i;
const NEGATOR = /\b(no|not|never|without|doesn|does\s?not)\b|n[’'`]t/i;
function stripHonestDenials(src) {
  return src
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !(NEGATOR.test(sentence) && BANNED_ROOT.test(sentence)))
    .join(" ");
}
function stripApprovedSuppressionCopy(src) {
  return src.replace(/hidden for you/gi, "");
}
for (const [name, src] of [["block", blockSrc], ["detail", detailSrc], ["signals module", signalsSrc]]) {
  const code = stripApprovedSuppressionCopy(stripHonestDenials(stripComments(src)));
  for (const rx of FORBIDDEN) {
    assert(`copy audit: ${name} makes no affirmative ${rx} claim`, !rx.test(code));
  }
}
// The suppression copy itself must stay plain — exactly the approved words.
not("suppression copy makes no learning claim", blockSrc,
  "tune your feed", "Learning your taste", "Personalizing");

// ─── Report ─────────────────────────────────────────────────────────────────
if (failed > 0) {
  console.log(`Discovery Loop signal frontend contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Discovery Loop signal frontend contract — ${passed}/${passed} passed`);
