import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  evaluateSelfVersePostVisibility,
  normalizeSelfVersePostVisibility,
} from "../verseArch/shared/selfVerseVisibilityPolicy.js";
import {
  deriveReaderSetupState,
  createReaderRequestCoordinator,
  draftFingerprint,
  mergeReaderPages,
  parseReaderUrl,
  writeReaderUrl,
} from "../../rora-frontend/src/blocks/features/reader/readerRuntimeModel.js";
import {
  __resetRecipeRuntimeActionRegistryForTests,
  createRecipeRuntimeGeneration,
  dispatchRecipeRuntimeAction,
  registerRecipeRuntimeActions,
} from "../../rora-frontend/src/commands/recipeRuntimeActionRegistry.js";
import { buildCommands } from "../../rora-frontend/src/commands/providers/readerCommands.js";
import {
  decodeResourceListCursor,
  encodeResourceListCursor,
  resourceListCursorFingerprint,
} from "../verseArch/resources/verseResourcePagination.js";

let passed = 0;
async function check(name, run) {
  await run();
  passed += 1;
  process.stdout.write(`  ✓ ${name}\n`);
}

const owner = { userId: 7, ownerUserId: 7, isActiveMember: true };
const member = { userId: 8, ownerUserId: 7, isActiveMember: true };
const outsider = { userId: 9, ownerUserId: 7, isActiveMember: false };
const post = (visibility, extra = {}) => ({ user_id: 7, visibility, metadata: {}, ...extra });

await check("visibility vocabulary normalizes legacy and canonical values", () => {
  assert.equal(normalizeSelfVersePostVisibility("public"), "public");
  assert.equal(normalizeSelfVersePostVisibility("followers"), "members");
  assert.equal(normalizeSelfVersePostVisibility("members"), "members");
  assert.equal(normalizeSelfVersePostVisibility("private"), "owner_only");
  assert.equal(normalizeSelfVersePostVisibility("owner_only"), "owner_only");
  assert.equal(normalizeSelfVersePostVisibility("invented"), null);
});

await check("public/member/private matrix fails closed", () => {
  assert.equal(evaluateSelfVersePostVisibility(post("public"), outsider).canView, true);
  assert.equal(evaluateSelfVersePostVisibility(post("followers"), member).canView, true);
  assert.equal(evaluateSelfVersePostVisibility(post("followers"), outsider).canView, false);
  assert.equal(evaluateSelfVersePostVisibility(post("private"), owner).canView, true);
  assert.equal(evaluateSelfVersePostVisibility(post("private"), member).canView, false);
  assert.equal(evaluateSelfVersePostVisibility(post("invented"), owner).canView, false);
});

await check("private author authority is exact and does not come from role labels", () => {
  assert.equal(evaluateSelfVersePostVisibility({ ...post("private"), user_id: 8 }, member).canView, true);
  assert.equal(evaluateSelfVersePostVisibility(post("private"), { ...member, role: "owner", canManage: true }).canView, false);
});

await check("archived work is absent except explicit owner lifecycle projection", () => {
  const archived = post("public", { metadata: { reader: { kind: "work", archivedAt: "2026-08-04T00:00:00Z" } } });
  assert.equal(evaluateSelfVersePostVisibility(archived, owner).canView, false);
  assert.equal(evaluateSelfVersePostVisibility(archived, member, { includeArchivedOwner: true }).canView, false);
  assert.equal(evaluateSelfVersePostVisibility(archived, owner, { includeArchivedOwner: true }).canView, true);
});

await check("Reader URL state round-trips and invalid coordinates fail safe", () => {
  const url = writeReaderUrl("https://rora.test/verse/x?keep=1", { section: "references", topic: "field-notes", workId: "44" });
  assert.equal(url, "/verse/x?keep=1&section=references&topic=field-notes&work=44");
  assert.deepEqual(parseReaderUrl("?section=references&topic=field-notes&work=44"), {
    section: "references", topic: "field-notes", workId: "44", invalid: false,
  });
  assert.equal(parseReaderUrl("?section=admin&topic=../../x&work=secret").section, "archive");
  assert.equal(parseReaderUrl("?section=admin&topic=../../x&work=secret").workId, null);
  assert.equal(parseReaderUrl("?focusPostId=55").workId, "55");
});

await check("pagination merge is stable-id deduplicated", () => {
  assert.deepEqual(mergeReaderPages([{ id: "1", title: "old" }], [{ id: "1", title: "new" }, { id: "2" }]), [
    { id: "1", title: "new" }, { id: "2" },
  ]);
});

await check("Resource cursors bind Verse, viewer, and filters", () => {
  const filters = { scope_type: "verse", resource_type: "pdf" };
  const binding = resourceListCursorFingerprint({ verseId: 41, userId: 7, filters });
  const cursor = encodeResourceListCursor({ id: "r-2", created_at: "2026-08-04T00:00:00.123456Z" }, binding);
  assert.deepEqual(decodeResourceListCursor(cursor, binding), {
    ok: true, value: { id: "r-2", createdAt: "2026-08-04T00:00:00.123456Z" },
  });
  const otherViewer = resourceListCursorFingerprint({ verseId: 41, userId: 8, filters });
  assert.equal(decodeResourceListCursor(cursor, otherViewer).code, "INVALID_RESOURCE_CURSOR");
  assert.equal(decodeResourceListCursor("malformed", binding).code, "INVALID_RESOURCE_CURSOR");
});

await check("request coordinator aborts and suppresses a stale generation", () => {
  const coordinator = createReaderRequestCoordinator();
  const first = coordinator.begin();
  assert.equal(coordinator.isCurrent(first), true);
  const second = coordinator.begin();
  assert.equal(first.signal.aborted, true);
  assert.equal(coordinator.isCurrent(first), false);
  assert.equal(coordinator.isCurrent(second), true);
  coordinator.abort();
  assert.equal(coordinator.isCurrent(second), false);
});

await check("setup is canonical-state-derived and unsupported author bio is absent", () => {
  const tasks = [
    { key: "complete-author-bio" }, { key: "add-archive-description" }, { key: "choose-topics" },
    { key: "publish-first-work" }, { key: "add-first-reference" }, { key: "feature-work" }, { key: "share-reader" },
  ];
  const output = deriveReaderSetupState({
    tasks,
    description: "A real archive",
    works: [{ id: "1", topicKey: "papers", featured: true }],
    resources: [{ id: "r", status: "active", moderationStatus: "clean" }],
    shareCompleted: true,
  });
  assert.equal(output.length, 6);
  assert.equal(output.every((task) => task.done), true);
  assert.equal(output.some((task) => task.key === "complete-author-bio"), false);
});

await check("dirty fingerprint is order-stable for attached Resource ids", () => {
  assert.equal(draftFingerprint({ title: "T", resourceIds: ["b", "a"] }), draftFingerprint({ title: "T", resourceIds: ["a", "b"] }));
  assert.notEqual(draftFingerprint({ title: "T" }), draftFingerprint({ title: "Changed" }));
});

await check("generation-scoped registry dispatches once and ignores stale cleanup", () => {
  __resetRecipeRuntimeActionRegistryForTests();
  let calls = 0;
  const first = createRecipeRuntimeGeneration();
  const cleanupFirst = registerRecipeRuntimeActions({ recipeKey: "reader", verseId: 41, generation: first, actions: { save: () => { calls += 10; } } });
  const second = createRecipeRuntimeGeneration();
  const cleanupSecond = registerRecipeRuntimeActions({ recipeKey: "reader", verseId: 41, generation: second, actions: { save: () => { calls += 1; } } });
  cleanupFirst();
  assert.deepEqual(dispatchRecipeRuntimeAction({ recipeKey: "reader", verseId: 41, action: "save", dispatchId: "one" }), { handled: true, replayed: false });
  assert.deepEqual(dispatchRecipeRuntimeAction({ recipeKey: "reader", verseId: 41, action: "save", dispatchId: "one" }), { handled: true, replayed: true });
  assert.equal(calls, 1);
  assert.equal(dispatchRecipeRuntimeAction({ recipeKey: "reader", verseId: 42, action: "save" }).handled, false);
  cleanupSecond();
  assert.equal(dispatchRecipeRuntimeAction({ recipeKey: "reader", verseId: 41, action: "save" }).handled, false);
});

await check("unsupported Reader command descriptors are absent", () => {
  const ids = buildCommands({ capabilities: { resources: true, setup: true, design: true, stats: true } }).map((command) => command.id);
  assert.equal(ids.includes("reader:manage-topics"), false);
  assert.equal(ids.includes("reader:feature-work"), false);
  assert.equal(ids.includes("reader:new-work"), true);
  assert.equal(ids.includes("reader:edit-profile"), true);
});

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (relative) => fs.readFileSync(path.join(repoRoot, relative), "utf8");
const sql = read("backend-logic/scripts/sql/2026-08-04_reader_work_mutation_authority.sql");
const service = read("backend-logic/verseArch/recipes/readerRuntimeService.js");
const verseService = read("backend-logic/verseArch/verseService.js");
const routes = read("backend-logic/verseArch/recipes/readerRoutes.js");
const substrate = read("backend-logic/verseArch/shared/verseContentSubstrate.js");
const nav = read("rora-frontend/src/verseNav.jsx");
const hook = read("rora-frontend/src/blocks/features/reader/useReaderRuntime.js");
const block = read("rora-frontend/src/blocks/features/readerArchiveBlock.jsx");

await check("feature SQL changes only featured plus revision/audit coordinates", () => {
  const featureStart = sql.indexOf("  IF p_operation = 'feature' THEN");
  const featureBranch = sql.slice(featureStart, sql.indexOf("ELSIF p_operation = 'edit'", featureStart));
  assert.match(featureBranch, /jsonb_set\(v_reader, '\{featured\}'/);
  assert.doesNotMatch(featureBranch, /text_content|visibility|media|hashtags|resourceIds/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /idempotency_mismatch/);
  assert.match(sql, /stale_write/);
});

await check("typed Reader routes require auth/rate limit and never accept actor identity", () => {
  assert.match(routes, /requireAuth/);
  assert.match(routes, /rateLimit\("reader-write"/);
  assert.doesNotMatch(routes, /req\.body\.(actor|userId|role|canManage)/);
  assert.match(service, /requireOwner: true/);
  assert.match(service, /READER_PUBLICATION_FORBIDDEN/);
  assert.match(verseService, /key === "archivedAt"/);
  assert.match(verseService, /READER_RESOURCE_INVALID/);
});

await check("shared list/item boundaries call one pure visibility owner", () => {
  assert.match(substrate, /filterSelfVersePostsByVisibility/);
  assert.match(substrate, /fetchAuthorizedSelfVersePost/);
  assert.match(substrate, /evaluateSelfVersePostVisibility/);
});

await check("Reader runtime has no global action event or database client and bounds supplementary timers", () => {
  assert.doesNotMatch(nav, /rora:reader-action/);
  assert.doesNotMatch(hook, /supabase|createClient/);
  assert.equal((hook.match(/window\.setInterval/g) || []).length, 2);
  assert.equal((hook.match(/window\.clearInterval/g) || []).length, 2);
  assert.match(hook, /document\.visibilityState === "hidden"/);
  assert.match(hook, /visibilitychange/);
  assert.doesNotMatch(block, /axios|addEventListener|rora:reader-action/);
  assert.match(hook, /registerRecipeRuntimeActions/);
  assert.match(hook, /createReaderRequestCoordinator/);
  assert.match(hook, /loadMoreArchived/);
});

process.stdout.write(`Reader canonical runtime contract — ${passed}/${passed} passed\n`);
