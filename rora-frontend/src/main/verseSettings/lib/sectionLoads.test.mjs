// Release 2.2.19 (owner item 19): "the settings can't even load". Verse Settings waited behind one serial gate and
// read every section's data on mount (the whole Main cockpit included); one failure blanked all six sections.
// These hold the replacement: each section loads its own reads when it opens, fails on its own with a Retry for
// exactly what failed, and the cockpit is read only for a backer's Join Manager.
//   node --test src/main/verseSettings/lib/sectionLoads.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createLazyResource } from "./lazyResource.js";
import { sectionLoadState, VERSE_SETTINGS_SECTIONS, wantedResources } from "./sectionLoads.js";

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
};

// A page's reads, with a call count each, built from the real resource store.
function page(outcomes) {
  const calls = Object.fromEntries(Object.keys(outcomes).map((key) => [key, 0]));
  const resources = Object.fromEntries(Object.entries(outcomes).map(([key, outcome]) => [key, createLazyResource(async () => {
    calls[key] += 1;
    return outcome(calls[key]);
  }, { errorMessage: (error) => error.message })]));
  const open = async (sectionKeys, viewer = {}) => {
    const wanted = wantedResources(sectionKeys, viewer);
    await Promise.all([...wanted].filter((key) => resources[key]).map((key) => resources[key].want()));
    return wanted;
  };
  const states = () => Object.fromEntries(Object.entries(resources).map(([key, resource]) => [key, resource.getState()]));
  return { calls, resources, open, states };
}

const ok = (value) => () => value;
const fails = (message) => () => { throw new Error(message); };

test("opening one section reads only what that section needs", async () => {
  const p = page({ verseSystem: ok({}), main: ok({}), owned: ok({}), joined: ok([]), cockpit: ok([]) });
  await p.open(["data"], { backer: true });
  assert.deepEqual(p.calls, { verseSystem: 1, main: 0, owned: 0, joined: 0, cockpit: 0 });
  assert.equal(sectionLoadState("data", p.states()).status, "ready");
  // Untouched sections are not "loaded"; they have simply not been asked for.
  assert.equal(p.states().owned.status, "idle");
});

test("the cockpit is not read until Join Manager opens, and never for a non-backer", async () => {
  const p = page({ verseSystem: ok({}), main: ok({}), owned: ok({}), joined: ok([]), cockpit: ok([]) });
  await p.open(["data", "recommendations", "shortcuts", "verse-lifecycle", "owner-notifications", "support-access"], { backer: true });
  assert.equal(p.calls.cockpit, 0, "no other section reads the cockpit");
  await p.open(["joined-manager"], { backer: false });
  assert.equal(p.calls.cockpit, 0, "a non-backer's Join Manager never reads it");
  await p.open(["joined-manager"], { backer: true });
  assert.equal(p.calls.cockpit, 1, "a backer's Join Manager reads it once");
  await p.open(["joined-manager"], { backer: true });
  assert.equal(p.calls.cockpit, 1, "and not again on reopening");
  assert.equal(wantedResources(ALL(), { backer: false }).has("cockpit"), false);
  assert.equal(wantedResources(ALL(), { backer: true }).has("cockpit"), true);
});

function ALL() {
  return VERSE_SETTINGS_SECTIONS.map((section) => section.key);
}

test("one section's failure leaves the others loaded and puts Retry in that section only", async () => {
  const p = page({
    verseSystem: ok({}),
    main: ok({}),
    owned: fails("Failed to load your Verses."),
    joined: ok([{ verseId: 4 }]),
    cockpit: fails("cockpit down"),
  });
  await p.open(ALL(), { backer: true });
  const states = p.states();

  for (const key of ["data", "recommendations", "shortcuts", "owner-notifications", "joined-manager"]) {
    assert.equal(sectionLoadState(key, states).status, "ready", `${key} still shows`);
  }
  for (const key of ["verse-lifecycle", "support-access"]) {
    assert.deepEqual(sectionLoadState(key, states), { status: "error", error: "Failed to load your Verses.", retry: ["owned"] });
  }
  // Owned and the cockpit are optional for Join Manager: their failure never fails it.
  assert.equal(sectionLoadState("joined-manager", states).status, "ready");

  // Retry reloads exactly the failed read, and the section recovers.
  p.resources.owned = createLazyResource(async () => ({ owned: [] }));
  await p.resources.owned.reload();
  assert.equal(sectionLoadState("verse-lifecycle", p.states()).status, "ready");
  assert.equal(p.calls.verseSystem, 1, "Retry in one section re-reads nothing else");
});

test("a section that needs two reads waits for both and names the one that failed", () => {
  const ready = { status: "ready", error: "" };
  assert.equal(sectionLoadState("recommendations", { verseSystem: ready, main: { status: "loading" } }).status, "loading");
  assert.deepEqual(
    sectionLoadState("recommendations", { verseSystem: ready, main: { status: "error", error: "Failed to load settings." } }),
    { status: "error", error: "Failed to load settings.", retry: ["main"] },
  );
  assert.equal(sectionLoadState("recommendations", { verseSystem: ready, main: ready }).status, "ready");
});

test("a read starts once, a failure waits for Retry, and a reload keeps what is shown", async () => {
  let attempt = 0;
  const gate = deferred();
  const resource = createLazyResource(async () => {
    attempt += 1;
    if (attempt === 1) throw new Error("offline");
    if (attempt === 3) await gate.promise;
    if (attempt === 4) throw new Error("refresh failed");
    return { rows: attempt };
  }, { errorMessage: (error) => error.message });

  assert.equal(resource.getState().status, "idle");
  await resource.want();
  assert.deepEqual([resource.getState().status, resource.getState().error], ["error", "offline"]);
  await resource.want();
  assert.equal(attempt, 1, "want() after a failure does not retry by itself");

  await resource.reload();
  assert.deepEqual(resource.getState().data, { rows: 2 });

  const refreshing = resource.reload();
  assert.equal(resource.getState().status, "ready", "rows stay on screen while they refresh");
  assert.equal(resource.getState().refreshing, true);
  gate.resolve();
  await refreshing;
  assert.deepEqual(resource.getState().data, { rows: 3 });

  await resource.reload();
  assert.equal(resource.getState().status, "ready", "a failed refresh keeps the rows");
  assert.equal(resource.getState().error, "refresh failed");
  assert.deepEqual(resource.getState().data, { rows: 3 });
});

test("a session reset drops a read still in flight", async () => {
  const gate = deferred();
  const resource = createLazyResource(() => gate.promise);
  const pending = resource.want();
  resource.reset();
  gate.resolve({ account: "previous" });
  await pending;
  assert.equal(resource.getState().status, "idle");
  assert.equal(resource.getState().data, undefined);
});

test("the page has no single gate and reads nothing for the page itself", () => {
  const source = readFileSync(new URL("../VerseSettingsPage.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /axios\.get\(/, "every read belongs to a section's hook");
  assert.doesNotMatch(source, /\/rora\/main\/cockpit/);
  assert.doesNotMatch(source, /if \(loading\) \{\s*content =/, "no page-wide spinner");
  const root = readFileSync(new URL("../hooks/useVerseRootSettings.js", import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(root, /verses\/metadata|joined-list|verses\/joined|verses\/hub/, "the root read is settings-root alone");
});
