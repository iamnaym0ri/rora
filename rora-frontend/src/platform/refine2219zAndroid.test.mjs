// Release 2.2.19z (owner, 23 Nov; store fixes from coord/assess-2219y, then #2665-#2667):
//   1. AI consent before the first Assemble: once per ACCOUNT on any device (#2680: the server keeps the answer, this
//      device caches it), Not now sends and remembers nothing; the owner's copy (#2678, with the About AI setup link
//      inside the text), checked against r18 p8 and the code;
//   2. the backer badge is gone on every platform (Settings section, profile and card badges, the Join Manager
//      switch), and Hide ads is gone everywhere; the server's data and routes are untouched;
//   3. tablets: no build-level filter is reliable, so the manifest declares none and tablets are excluded in Play
//      Console's device catalog; a tablet that slips through keeps the portrait lock on Android 16 (#2671,
//      PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY) (report: docs/reports/refine-2219z-android-2026-11-23.md);
//   4. the sign-up "Have a backer key?" field is gone on every platform (owner directive); the server still accepts
//      the optional field, the client just never sends it.
// VerseGenerateFlow.jsx and SettingsPage.jsx import axios.jsx and cannot load under node, so their wiring is pinned
// by source; the consent store is pure and is exercised directly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";

import {
  AI_CONSENT_COPY,
  AI_CONSENT_PATH,
  AI_SETUP_CONSENT_KEY,
  AI_SETUP_CONSENT_PENDING_KEY,
  AI_SETUP_COPY_VERSION,
  aiConsentBeforeAssemble,
  consentToAiSetup,
  hasAiSetupConsent,
  hasPendingAiSetupConsent,
  rememberAiSetupConsent,
  resetAiSetupConsentMemory,
  retryPendingAiSetupConsent,
} from "../pages/verseAssembly/aiSetupConsent.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const flow = read("../pages/VerseGenerateFlow.jsx");
const settings = read("../main/settings/SettingsPage.jsx");
const manifest = read("../../android/app/src/main/AndroidManifest.xml");
const noComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/[^\n]*/g, "$1");

function sourceFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (/\.(jsx?|css)$/.test(name) && !/\.test\./.test(name)) out.push(path);
  }
  return out;
}
const SRC = decodeURIComponent(new URL("..", import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, "$1").replace(/\/$/, "");

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  const writes = [];
  return {
    writes,
    store: {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => { writes.push([key, value]); data.set(key, String(value)); },
      removeItem: (key) => data.delete(key),
    },
  };
}

function body(name) {
  const start = flow.indexOf(`const ${name} = useCallback(`);
  assert.ok(start >= 0, `${name} exists`);
  // Up to the hook's dependency list: a block body ends at "}, [", a one-line arrow at its first "]);".
  const end = Math.min(...[flow.indexOf("}, [", start), flow.indexOf("]);", start)].filter((at) => at > start));
  return flow.slice(start, end);
}

// ---------------------------------------------------------------- 1. consent ---

test("the device cache is per account, and only a yes is cached", () => {
  resetAiSetupConsentMemory();
  const { store, writes } = memoryStorage();
  const storage = () => store;
  assert.equal(hasAiSetupConsent("101", { storage }), false, "a new account is asked");
  assert.equal(writes.length, 0, "asking writes nothing");
  assert.equal(rememberAiSetupConsent("101", { storage }), true);
  assert.equal(hasAiSetupConsent("101", { storage }), true, "Continue is remembered");
  assert.equal(hasAiSetupConsent("202", { storage }), false, "another account on the same device is still asked");
  assert.deepEqual(JSON.parse(store.getItem(AI_SETUP_CONSENT_KEY)), ["101"], "only the account id is kept");
  // A fresh page (memory gone) still knows: it is on the device, not in this session only.
  resetAiSetupConsentMemory();
  assert.equal(hasAiSetupConsent("101", { storage }), true, "it never shows again for that account");
});

test("storage that fails still keeps the yes for this session, and bad ids are never remembered", () => {
  resetAiSetupConsentMemory();
  const broken = () => ({ getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("quota"); } });
  assert.equal(rememberAiSetupConsent("303", { storage: broken }), false, "nothing reached storage");
  assert.equal(hasAiSetupConsent("303", { storage: broken }), true, "a retry in this session is not asked again");
  const { store } = memoryStorage({ [AI_SETUP_CONSENT_KEY]: "not json" });
  assert.equal(hasAiSetupConsent("404", { storage: () => store }), false, "a damaged list reads as empty");
  for (const bad of [null, undefined, "", "a b", "x".repeat(129)]) {
    assert.equal(rememberAiSetupConsent(bad, { storage: () => store }), false);
    assert.equal(hasAiSetupConsent(bad, { storage: () => store }), false);
  }
  resetAiSetupConsentMemory();
});

test("the list keeps the 16 most recent accounts", () => {
  resetAiSetupConsentMemory();
  const { store } = memoryStorage();
  for (let n = 1; n <= 18; n += 1) rememberAiSetupConsent(`acct${n}`, { storage: () => store });
  const list = JSON.parse(store.getItem(AI_SETUP_CONSENT_KEY));
  assert.equal(list.length, 16);
  assert.equal(list[0], "acct3");
  assert.equal(list.at(-1), "acct18");
  resetAiSetupConsentMemory();
});

// The server's answer, faked: `read` is the GET, `write` the POST. Each call is recorded.
function fakeServer({ consented = false, readFails = false, writeFails = false } = {}) {
  const calls = { reads: 0, writes: [] };
  return {
    calls,
    read: async () => {
      calls.reads += 1;
      if (readFails) throw Object.assign(new Error("offline"), { response: readFails === 503 ? { status: 503 } : undefined });
      return { consented, consentedAt: consented ? "2026-11-23T21:00:00.000Z" : null, copyVersion: consented ? AI_SETUP_COPY_VERSION : null };
    },
    write: async (body) => {
      calls.writes.push(body);
      if (writeFails) throw new Error("offline");
      return { data: { consented: true, consentedAt: "2026-11-23T21:00:00.000Z" } };
    },
  };
}

test("a yes given on another device (GET consented: true) means no sheet, and is then cached here", async () => {
  resetAiSetupConsentMemory();
  const { store } = memoryStorage();
  const storage = () => store;
  const server = fakeServer({ consented: true });
  assert.equal(await aiConsentBeforeAssemble("501", { read: server.read, storage }), true, "assembles, no sheet");
  assert.equal(server.calls.reads, 1, "one read");
  assert.equal(hasAiSetupConsent("501", { storage }), true, "the yes is cached for this account");
  assert.equal(await aiConsentBeforeAssemble("501", { read: server.read, storage }), true);
  assert.equal(server.calls.reads, 1, "a cached yes skips the read");
  assert.equal(server.calls.writes.length, 0, "reading never writes");
  // Another account on the same device is read for itself.
  const other = fakeServer({ consented: false });
  assert.equal(await aiConsentBeforeAssemble("502", { read: other.read, storage }), false, "no yes: the sheet");
  assert.equal(other.calls.reads, 1);
  assert.equal(hasAiSetupConsent("502", { storage }), false, "a no is never cached");
  resetAiSetupConsentMemory();
});

test("a failed GET (offline or 5xx) shows the sheet and caches nothing", async () => {
  for (const readFails of [true, 503]) {
    resetAiSetupConsentMemory();
    const { store, writes } = memoryStorage();
    const server = fakeServer({ readFails });
    assert.equal(await aiConsentBeforeAssemble("601", { read: server.read, storage: () => store }), false, "the sheet, the safe default");
    assert.equal(writes.length, 0, "nothing stored");
  }
  // A malformed answer is not a yes.
  resetAiSetupConsentMemory();
  const { store } = memoryStorage();
  for (const answer of [null, {}, { consented: "true" }, { consented: 1 }]) {
    assert.equal(await aiConsentBeforeAssemble("602", { read: async () => answer, storage: () => store }), false);
  }
  resetAiSetupConsentMemory();
});

test("Build my Verse posts the yes; a POST failure keeps the yes here and is sent again on the next Create Verse", async () => {
  resetAiSetupConsentMemory();
  const { store } = memoryStorage();
  const storage = () => store;
  const down = fakeServer({ writeFails: true });
  assert.equal(await consentToAiSetup("701", { write: down.write, storage }), false, "the server didn't get it");
  assert.deepEqual(down.calls.writes, [{ copyVersion: "ai-setup-2026-11-23" }], "the contract's body");
  assert.equal(hasAiSetupConsent("701", { storage }), true, "the person said yes: kept here, so this device assembles");
  assert.equal(hasPendingAiSetupConsent("701", { storage }), true, "and it waits for the server");
  assert.deepEqual(JSON.parse(store.getItem(AI_SETUP_CONSENT_PENDING_KEY)), ["701"], "only the account id");
  // A new page (memory gone): the next Create Verse sends it again, quietly.
  resetAiSetupConsentMemory();
  const up = fakeServer();
  assert.equal(await retryPendingAiSetupConsent("701", { write: up.write, storage }), true);
  assert.deepEqual(up.calls.writes, [{ copyVersion: AI_SETUP_COPY_VERSION }]);
  assert.equal(hasPendingAiSetupConsent("701", { storage }), false, "confirmed: nothing pending");
  assert.equal(await retryPendingAiSetupConsent("701", { write: up.write, storage }), false, "nothing left to send");
  assert.equal(up.calls.writes.length, 1);
  // A POST that works the first time leaves nothing pending.
  const ok = fakeServer();
  assert.equal(await consentToAiSetup("702", { write: ok.write, storage }), true);
  assert.equal(hasPendingAiSetupConsent("702", { storage }), false);
  // Storage that fails still keeps the pending yes for this session.
  const broken = () => ({ getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("quota"); } });
  assert.equal(await consentToAiSetup("703", { write: down.write, storage: broken }), false);
  assert.equal(hasPendingAiSetupConsent("703", { storage: broken }), true);
  assert.equal(await retryPendingAiSetupConsent("703", { write: up.write, storage: broken }), true);
  resetAiSetupConsentMemory();
});

test("the flow: Assemble asks first, Build my Verse records and assembles without waiting, Not now sends nothing", () => {
  assert.match(flow, /onGenerate=\{requestAssemble\}/, "the form's Assemble button goes through the question");
  assert.doesNotMatch(flow, /onGenerate=\{\(\) => generate\(\)\}/, "no direct path from the button to generate");
  const ask = body("requestAssemble");
  assert.match(ask, /if \(hasAiSetupConsent\(account\)\) \{\s*generate\(\);\s*return;\s*\}/, "a cached yes assembles at once");
  assert.match(ask, /await aiConsentBeforeAssemble\(account, \{ read: readAiConsent \}\)/, "otherwise one read");
  assert.match(ask, /if \(allowed\) generate\(\);\s*else setAiConsent\("ask"\);/, "yes assembles, anything else asks");
  assert.match(ask, /if \(!nativeSessionBoundary\.current\(generation\)\) return;/, "an answer for another session is dropped");
  assert.match(ask, /if \(!liveRef\.current\) return;/, "a closed Create Verse never starts an assembly");
  assert.match(flow, /&& !aiConsentChecking\n/, "Assemble waits (disabled) while the read is out");
  const go = body("continueAssemble");
  assert.match(go, /void consentToAiSetup\(nativeSessionBoundary\.account\(\), \{ write: writeAiConsent \}\);/, "not awaited: never blocks");
  assert.ok(go.indexOf("consentToAiSetup") < go.indexOf("generate()"), "Build my Verse records before it assembles");
  const no = body("declineAssemble");
  assert.match(no, /useCallback\(\(\) => setAiConsent\(null\)/);
  for (const forbidden of ["generate", "axios", "writeAiConsent", "readAiConsent", "consentToAiSetup", "rememberAiSetupConsent", "saveDraft"]) {
    assert.equal(no.includes(forbidden), false, `Not now does not ${forbidden}`);
  }
  assert.match(flow, /void retryPendingAiSetupConsent\(nativeSessionBoundary\.account\(\), \{ write: writeAiConsent \}\);/,
    "opening Create Verse sends a yes the server never confirmed");
  // The two requests: the contract's path, and connection checks, so a failure raises no notice or toast.
  assert.equal(AI_CONSENT_PATH, "/rora/main/verse-create/ai-consent");
  assert.match(flow, /axios\.get\(AI_CONSENT_PATH, \{ withCredentials: true, roraConnectionCheck: true, timeout: 6000 \}\)\.then\(\(\{ data \}\) => data\)/);
  assert.match(flow, /axios\.post\(AI_CONSENT_PATH, body, \{ withCredentials: true, roraConnectionCheck: true, timeout: 15000 \}\)/);
  const notices = read("../api/serviceNoticeStore.js");
  assert.match(notices, /fail\(ticket, details\) \{\s*if \(!valid\(ticket\) \|\| ticket\.check\) return;/, "a check never raises a notice");
  assert.match(read("../axios.jsx"), /check: config\.roraConnectionCheck === true/);
  assert.doesNotMatch(body("continueAssemble") + body("requestAssemble"), /toast/i, "no toast for this");
  assert.match(flow, /<AIConsentSheet onContinue=\{continueAssemble\} onNotNow=\{declineAssemble\} onAbout=\{\(\) => setAiConsent\("about"\)\} \/>/);
  assert.match(flow, /<AISetupModal onClose=\{\(\) => setAiConsent\("ask"\)\} \/>/, "About AI setup returns to the question");
  assert.match(flow, /title=\{AI_CONSENT_COPY\.title\}\s*onClose=\{onNotNow\}/, "X, outside, Back and Escape are Not now");
});

test("About AI setup is a link inside the last sentence: a real button, announced as opening a dialog, 44 px to tap", () => {
  const sheet = flow.slice(flow.indexOf("function AIConsentSheet("), flow.indexOf("function VisualUploadButton("));
  assert.match(sheet, /<p>\s*\{AI_CONSENT_COPY\.learnMore\.before\}\s*<button type="button" className="vg-ai-consent-about" onClick=\{onAbout\} aria-haspopup="dialog">\{AI_CONSENT_COPY\.learnMore\.link\}<\/button>\s*\{AI_CONSENT_COPY\.learnMore\.after\}\s*<\/p>\s*<\/div>/,
    "inside the copy, as its last line; the separate link below is gone");
  assert.equal((sheet.match(/vg-ai-consent-about/g) || []).length, 1, "one About AI setup control");
  const css = read("../verse-generate.css");
  const link = css.slice(css.indexOf(".vg-ai-consent-overlay .vg-ai-consent-about {"), css.indexOf(".vg-ai-consent-overlay .main-surface-modal-footer"));
  assert.match(link, /display: inline;/, "it sits in the sentence");
  assert.match(link, /text-decoration: underline;/, "it looks like a link");
  assert.match(link, /color: #fff;/, "white against the grey text");
  assert.match(link, /::after \{\s*content: ""; position: absolute;[^}]*height: 44px;/, "a 44 px touch target");
  assert.match(css, /\.vg-ai-consent-overlay \.vg-ai-consent-about:focus-visible/, "a visible keyboard focus");
});

test("the sheet's words are the owner's copy (#2678), each claim true against r18 p8 and the code", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(AI_CONSENT_COPY)), {
    title: "Your Verse is built with AI",
    paragraphs: [
      "To build your Verse, Rora uses an AI tool from Anthropic to match your description to the right blocks, layout and design.",
      "Only what you describe here is shared. Your name, messages and photos aren\u2019t sent to it, and Anthropic doesn\u2019t use your words to train its AI.",
    ],
    learnMore: { before: "To learn more, read ", link: "About AI setup", after: "." },
    continue: "Build my Verse",
    notNow: "Not now",
  });
  const words = AI_CONSENT_COPY.paragraphs.join(" ");
  assert.match(words, /Anthropic/, "the company that receives the description is named (5.1.2(i))");
  assert.doesNotMatch(words, /Claude/, "the product name isn't needed (#2677)");
  assert.doesNotMatch(words, /what you write here/, "the Verse's name and address are written here too, and they are not sent");
  assert.doesNotMatch(words, /stay with Rora/, "photos and media also go to Rora's checking services (r18 p8)");
  assert.doesNotMatch(words, /features/, "the builder's word is blocks");
  // What the builder shows people: the look, the layout and the blocks are its own nouns.
  const explain = read("../pages/verseAssembly/assemblyExplanations.js");
  const result = read("../pages/verseAssembly/AssemblyResultScreen.jsx");
  assert.match(explain, /title: "Layout"/);
  assert.match(explain, /title: "Look and feel"/);
  assert.match(result, /Your starting blocks/);
  // Privacy Policy r18 p8.
  const catalog = JSON.parse(read("../../../shared/legal/catalog.json"));
  const docs = Array.isArray(catalog.documents) ? catalog.documents : Object.values(catalog.documents || catalog);
  const privacy = docs.filter((doc) => doc?.contentText && /"title":"Privacy Policy"/.test(doc.contentText)).at(-1);
  const p8 = JSON.parse(privacy.contentText).sections.find((section) => section.id === "p8").paragraphs.join(" ");
  assert.match(p8, /Anthropic receives the description and setup drafts you submit/);
  assert.match(p8, /Anthropic doesn't use this to train its models/);
  assert.match(p8, /The setup name, account details, private conversations and uploaded visuals are not added to the model input/);
  assert.match(p8, /Arachnid Shield/, "photos do go to other services, so they don't simply 'stay with Rora'");
  // What reaches Anthropic: the planner's prompt is the description (and Claude's own reading of it); the request
  // body is the model, Rora's instructions, that content and the output format, with no user id.
  const planner = read("../../../backend-logic/verseArch/translation/core/planner.mjs");
  assert.match(planner, /export function describeUserBrief\(description, understanding = null\)/);
  const adapter = read("../../../backend-logic/intelligenceArch/adapters/anthropicAdapter.mjs");
  const body = adapter.slice(adapter.indexOf("export function buildRequest("), adapter.indexOf("export function declinedAttempts("));
  assert.ok(body.length > 100);
  assert.doesNotMatch(body, /metadata|user_id|userId/);
});

// ------------------------------------------------------- 2. backer and ads ---

test("Settings has no Backer Badge section on any platform: no code, no status, no menu entry", () => {
  const code = noComments(settings);
  assert.doesNotMatch(code, /backer|Backer/, "no backer section, state, handler or redeem call");
  assert.doesNotMatch(code, /Claim Code|cockpit\/backer-badge/);
  const rail = read("../main/settings/components/SettingsRail.jsx");
  assert.doesNotMatch(rail, /backerBadge|backerPrivileges|\bAward\b|\bCrown\b/, "no menu icon and no dead icon import");
  const card = read("../main/settings/components/SettingsSectionCard.jsx");
  assert.doesNotMatch(card, /eyebrow/, "the eyebrow existed only for Backer Privileges");
});

test("no backer badge is shown anywhere: the component, its hook and every caller's badge plumbing are gone", () => {
  for (const gone of ["../components/BackerBadge.jsx", "../components/BackerBadge.css", "../main/verseSettings/hooks/useBackerBadges.js"]) {
    assert.equal(existsSync(new URL(gone, import.meta.url)), false, `${gone} is deleted`);
  }
  const files = sourceFiles(SRC);
  assert.ok(files.length > 500, "the walk sees the source tree");
  const offenders = files
    .filter((path) => /BackerBadge|UsernameWithBadge|resolveBackerBadgeState|resolveCockpitBackerBadgeState|useBackerBadges|selfBadgeState|badgeState=|backer-badge/.test(noComments(readFileSync(path, "utf8"))))
    .map((path) => path.slice(SRC.length + 1));
  assert.deepEqual(offenders, [], "no file renders, computes or toggles the badge");
  const label = read("../components/UsernameLabel.jsx");
  assert.match(label, /className=\{`rora-username-with-badge \$\{className\}`\.trim\(\)\}/, "the username keeps its markup and class");
});

test("no orphaned styles: the badge, its switch, the premium card and the badge status are gone from the CSS", () => {
  const css = sourceFiles(SRC).filter((path) => path.endsWith(".css")).map((path) => readFileSync(path, "utf8")).join("\n");
  for (const selector of [".rora-backer-badge", ".main-backer-badge-setting", ".main-settings-card--premium", ".main-settings-card-eyebrow", ".main-verse-settings-choice-action-status"]) {
    assert.equal(css.includes(selector), false, `${selector} is not styled any more`);
  }
  assert.match(css, /\.rora-username-with-badge \{/, "the username's own style stays");
});

test("Join Manager has no badge switch and Verse Settings never reads the cockpit", () => {
  const manager = read("../main/verseSettings/components/VerseJoinedManager.jsx");
  assert.doesNotMatch(manager, /backer|Backer|Badge/);
  const page = read("../main/verseSettings/VerseSettingsPage.jsx");
  assert.doesNotMatch(noComments(page), /backer|badges|cockpit/);
});

test("Hide ads is gone everywhere, and nothing writes the stored preference", () => {
  for (const gone of ["Hide ads", "/rora/main/ads/preference", "backerAdsDisabled", "BACKER_PRIVILEGES_SECTION", "Backer Privileges\""]) {
    assert.equal(settings.replace(/\/\/[^\n]*/g, "").includes(gone), false, `${gone} is gone`);
  }
});

// ------------------------------------------------------------- 3. tablets ---

test("the manifest declares no screen filter (tablets are excluded in Play Console, not in the build)", () => {
  // <supports-screens largeScreens=false> does not filter on Play, requiresSmallestWidthDp is not used for filtering,
  // and <compatible-screens> hides every unlisted size+density pair (the A16 is 450 dpi, not a documented value).
  for (const filter of ["<compatible-screens", "<supports-screens", "requiresSmallestWidthDp", "largestWidthLimitDp"]) {
    assert.equal(manifest.includes(filter), false, `${filter} is not declared`);
  }
  assert.match(manifest, /android:screenOrientation="portrait"/, "phones keep the portrait lock");
});

test("a tablet that slips through keeps the portrait lock on Android 16: the opt-out is declared once, on <application>", () => {
  const code = manifest.replace(/<!--[\s\S]*?-->/g, "");
  const property = /<property\s+android:name="android\.window\.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY"\s+android:value="true"\s*\/>/g;
  assert.equal((code.match(property) || []).length, 1, "declared exactly once, value true");
  const application = code.slice(code.indexOf("<application"), code.indexOf("</application>"));
  const firstActivity = application.indexOf("<activity");
  assert.ok(application.search(property) > 0 && application.search(property) < firstActivity, "a direct child of <application>, before any component");
  assert.doesNotMatch(code, /android:resizeableActivity|android:(min|max)AspectRatio/, "no other resizability knob that would change phones");
});

// ---------------------------------------------------- 4. sign-up backer key ---

test("sign-up asks for no backer key on any platform, and never sends one", () => {
  for (const page of ["../pages/Register.jsx", "../pages/RegisterComplete.jsx"]) {
    const code = read(page);
    assert.doesNotMatch(code, /backer|Backer/, `${page}: no field, state, draft, payload or error branch`);
    assert.doesNotMatch(code, /early supporter|Thank you for your support/, `${page}: no badge promise`);
    assert.match(code, /acceptedTerms: legalAccepted,/, `${page}: the completion payload is otherwise unchanged`);
  }
  const css = read("../pages/auth/signup-layout.css");
  assert.equal(css.includes("signup-backer"), false, "no orphaned sign-up backer styles");
});
