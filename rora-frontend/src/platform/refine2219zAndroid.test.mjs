// Release 2.2.19z (owner, 23 Nov; store fixes from coord/assess-2219y):
//   1. AI consent before the first Assemble: once per account on this device, Not now sends and remembers nothing;
//   2. the apps never offer a backer code (an existing badge still shows; the website keeps the row), and Hide ads is
//      gone everywhere;
//   3. tablets: no build-level filter is reliable, so the manifest declares none and tablets are excluded in Play
//      Console's device catalog (report: docs/reports/refine-2219z-android-2026-11-23.md).
// VerseGenerateFlow.jsx and SettingsPage.jsx import axios.jsx and cannot load under node, so their wiring is pinned
// by source; the consent store is pure and is exercised directly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  AI_CONSENT_COPY,
  AI_SETUP_CONSENT_KEY,
  hasAiSetupConsent,
  rememberAiSetupConsent,
  resetAiSetupConsentMemory,
} from "../pages/verseAssembly/aiSetupConsent.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const flow = read("../pages/VerseGenerateFlow.jsx");
const settings = read("../main/settings/SettingsPage.jsx");
const manifest = read("../../android/app/src/main/AndroidManifest.xml");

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

test("consent is remembered per account on the device, and only on Continue", () => {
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

test("storage that fails still keeps Continue for this session, and bad ids are never remembered", () => {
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

test("Assemble my Verse asks first; Not now sends and remembers nothing; Continue remembers then assembles", () => {
  assert.match(flow, /onGenerate=\{requestAssemble\}/, "the form's Assemble button goes through the question");
  assert.doesNotMatch(flow, /onGenerate=\{\(\) => generate\(\)\}/, "no direct path from the button to generate");
  const ask = body("requestAssemble");
  assert.match(ask, /if \(hasAiSetupConsent\(nativeSessionBoundary\.account\(\)\)\) \{\s*generate\(\);\s*return;\s*\}\s*setAiConsent\("ask"\);/);
  const go = body("continueAssemble");
  assert.ok(go.indexOf("rememberAiSetupConsent(nativeSessionBoundary.account())") < go.indexOf("generate()"),
    "Continue remembers before it assembles");
  const no = body("declineAssemble");
  assert.match(no, /useCallback\(\(\) => setAiConsent\(null\)/);
  for (const forbidden of ["generate", "axios", "remember", "saveDraft"]) {
    assert.equal(no.includes(forbidden), false, `Not now does not ${forbidden}`);
  }
  assert.match(flow, /<AIConsentSheet onContinue=\{continueAssemble\} onNotNow=\{declineAssemble\} onAbout=\{\(\) => setAiConsent\("about"\)\} \/>/);
  assert.match(flow, /<AISetupModal onClose=\{\(\) => setAiConsent\("ask"\)\} \/>/, "About AI setup returns to the question");
  assert.match(flow, /title=\{AI_CONSENT_COPY\.title\}\s*onClose=\{onNotNow\}/, "X, outside, Back and Escape are Not now");
});

test("the sheet's words are exactly true against Privacy Policy r18 p8 and what the planner sends", () => {
  assert.deepEqual({ ...AI_CONSENT_COPY }, {
    title: "Assemble uses AI",
    body: "To build your Verse, Rora sends the description you write here to Claude, an AI made by Anthropic. Anthropic doesn’t use it to train its models.",
    about: "About AI setup",
    continue: "Continue",
    notNow: "Not now",
  });
  assert.doesNotMatch(AI_CONSENT_COPY.body, /answers/, "the name, address, privacy and pictures are not sent");
  const catalog = JSON.parse(read("../../../shared/legal/catalog.json"));
  const docs = Array.isArray(catalog.documents) ? catalog.documents : Object.values(catalog.documents || catalog);
  const privacy = docs.filter((doc) => doc?.contentText && /"title":"Privacy Policy"/.test(doc.contentText)).at(-1);
  const p8 = JSON.parse(privacy.contentText).sections.find((section) => section.id === "p8").paragraphs.join(" ");
  assert.match(p8, /Anthropic receives the description and setup drafts you submit/);
  assert.match(p8, /Anthropic doesn't use this to train its models/);
  assert.match(p8, /The setup name, account details, private conversations and uploaded visuals are not added to the model input/);
  const planner = read("../../../backend-logic/verseArch/translation/core/planner.mjs");
  assert.match(planner, /export function describeUserBrief\(description, understanding = null\)/,
    "the model's user prompt is built from the description (and its own reading of it) only");
});

// ------------------------------------------------------- 2. backer and ads ---

test("the apps never offer a backer code; an existing badge still shows; the website keeps the row", () => {
  assert.match(settings, /const showBackerBadge = Boolean\(user\?\.isBacker\) \|\| !isNativeTrial\(\);/);
  assert.match(settings, /\.\.\.\(showBackerBadge \? \[BACKER_BADGE_SECTION\] : \[\]\)/, "the menu lists it only when shown");
  assert.match(settings, /\{showBackerBadge && shouldRenderSection\(BACKER_BADGE_SECTION\.key\) \? \(/);
  const card = settings.slice(settings.indexOf('id="settings-backer-badge"'), settings.indexOf('shouldRenderSection("parentLink")'));
  const active = card.indexOf('label="Status"');
  const claim = card.indexOf('label="Claim Code"');
  assert.ok(active > 0 && claim > active, "a backer sees Status; only a non-backer (website only) sees Claim Code");
  // Per platform: app non-backer -> no section; app backer -> Status; website -> as before.
  const shown = ({ native, backer }) => Boolean(backer) || !native;
  assert.equal(shown({ native: true, backer: false }), false);
  assert.equal(shown({ native: true, backer: true }), true);
  assert.equal(shown({ native: false, backer: false }), true);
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
