/**
 * Guard (#2797): every admin-portal destination must belong to a workspace the
 * sidebar renders. `visibleNavigation()` walks WORKSPACES, so a destination
 * whose `workspace` is not in that list (Takedown requests and Held text had
 * "moderation") silently drops out of the sidebar while its route and the
 * command palette still work.
 *
 *   node --test tests/adminPortalWorkspaces.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";

const { WORKSPACES, DESTINATIONS, ALL_ENTRIES, visibleNavigation } =
  await import("../../rora-admin-portal/src/portal/destinations.js");

const workspaceIds = new Set(WORKSPACES.map((workspace) => workspace.id));

test("every destination and child names a workspace that exists", () => {
  const orphans = ALL_ENTRIES
    .filter((entry) => !workspaceIds.has(entry.workspace))
    .map((entry) => `${entry.id} -> ${entry.workspace}`);
  assert.deepEqual(orphans, []);
});

test("an operator with every action sees every destination in the sidebar", () => {
  const shown = visibleNavigation(() => true).flatMap((workspace) => workspace.destinations.map((d) => d.id));
  assert.deepEqual([...shown].sort(), DESTINATIONS.map((d) => d.id).sort());
});

test("Takedown requests and Held text sit in Today, after Review Queue and Reports", () => {
  const today = visibleNavigation(() => true).find((workspace) => workspace.id === "today");
  const ids = today.destinations.map((d) => d.id);
  for (const id of ["takedown-requests", "held-texts"]) {
    assert.ok(ids.includes(id), `${id} missing from Today`);
    assert.ok(ids.indexOf(id) > ids.indexOf("reports"), `${id} should follow Reports`);
  }
  assert.ok(ids.indexOf("reports") > ids.indexOf("queue"));
});

test("they stay gated by their own actions, not by the workspace", () => {
  const only = (action) => visibleNavigation((actions) => actions.includes(action))
    .flatMap((workspace) => workspace.destinations.map((d) => d.id));
  assert.ok(only("view_takedown_requests").includes("takedown-requests"));
  assert.ok(!only("view_takedown_requests").includes("held-texts"));
  assert.ok(only("view_held_texts").includes("held-texts"));
  assert.ok(!only("review_queue").includes("takedown-requests"));
});
