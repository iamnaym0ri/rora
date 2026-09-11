#!/usr/bin/env node
// Translation Layer V2 — A5 live certification of the Verse lifecycle authority.
//
// Everything deterministic is already proven offline
// (`tests/verseLifecycleAuthority.mjs`, `tests/verseLifecycleReadPaths.mjs`).
// What can ONLY be proven live is the part that matters most: that an archived
// Verse actually disappears from every read path the A0 recon enumerated, and
// that restoring it brings it back intact.
//
// THIS WRITES TO PRODUCTION. It archives a real Verse, reads every path, and
// restores it — so it is a round trip, not a one-way change. The one deliberate
// one-way change is `--cleanup-217`, which discards the orphan V1 left behind.
//
//   node scripts/certifyVerseLifecycle.mjs --verse <id> --owner <userId> \
//        --i-understand-this-writes-to-production
//   node scripts/certifyVerseLifecycle.mjs --cleanup-217 --owner 50 \
//        --i-understand-this-writes-to-production
//
// Read paths exercised, all named by the A0 recon:
//   1. direct-ID fetch                       verseModel.fetchVerseById
//   2. slug routing                          verseModel.resolveVerseIdByName
//   3. discovery / browse                    verseModel.fetchDiscoverUserVerses
//   4. My Verses                             get_my_verses RPC (via fetchMyVerses)
//   5. slug UNIQUENESS (must still see it)   verseModel.fetchVerseBySlug
//   6. Reader runtime authority              resolveReaderRuntimeAuthority
//   7. Showcase runtime authority            resolveShowcaseRuntimeAuthority
//   8. Channel Hub chat authority            isActiveChannelHubRow on the row
//   9. the owner's archived list             verseModel.fetchOwnedVersesByStatus

import "dotenv/config";

import * as verseModel from "../verseArch/verseModel.js";
import {
  archiveVerse,
  restoreVerse,
  discardVerse,
  listArchivedVerses,
  DISCARD_ORIGIN,
} from "../verseArch/lifecycle/verseLifecycleService.js";
import { resolveReaderRuntimeAuthority } from "../verseArch/recipes/readerRuntimeService.js";
import { resolveShowcaseRuntimeAuthority } from "../verseArch/recipes/showcaseRuntimeService.js";
import { isActiveChannelHubRow } from "../verseArch/services/channelHubChatAuthority.js";

function arg(flag) {
  const i = process.argv.indexOf(flag);
  return i === -1 ? null : process.argv[i + 1];
}
const has = (flag) => process.argv.includes(flag);

if (!has("--i-understand-this-writes-to-production")) {
  console.error([
    "",
    "REFUSING TO RUN.",
    "",
    "This changes a real Verse's lifecycle status in the live database.",
    "",
    "  node scripts/certifyVerseLifecycle.mjs --verse <id> --owner <userId> --i-understand-this-writes-to-production",
    "  node scripts/certifyVerseLifecycle.mjs --cleanup-217 --owner 50 --i-understand-this-writes-to-production",
    "",
  ].join("\n"));
  process.exit(2);
}

const ownerId = Number(arg("--owner"));
if (!Number.isInteger(ownerId) || ownerId <= 0) {
  console.error("A valid --owner <userId> is required.");
  process.exit(2);
}

let checks = 0;
let failures = 0;
function check(label, actual, expected) {
  checks += 1;
  const ok = actual === expected;
  if (!ok) failures += 1;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  (got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`}`);
}

async function safe(fn) {
  try { return { ok: true, value: await fn() }; }
  catch (error) { return { ok: false, error }; }
}

/** Every read path, evaluated against one Verse, as booleans. */
async function readPathSnapshot({ verseId, slug, ownerUserId }) {
  const byId = await safe(() => verseModel.fetchVerseById(verseId));
  const bySlugRouting = await safe(() => verseModel.resolveVerseIdByName(slug));
  const bySlugUniqueness = await safe(() => verseModel.fetchVerseBySlug(slug));
  const discover = await safe(() => verseModel.fetchDiscoverUserVerses({ query: slug, limit: 60 }));
  const mine = await safe(() => verseModel.fetchMyVerses(ownerUserId));
  const reader = await safe(() => resolveReaderRuntimeAuthority({ verseId, userId: ownerUserId }));
  const showcase = await safe(() => resolveShowcaseRuntimeAuthority({ verseId, userId: ownerUserId }));
  const raw = await safe(() => verseModel.fetchVerseById(verseId, { includeTerminal: true }));
  const archivedList = await safe(() => listArchivedVerses({ actorUserId: ownerUserId }));

  return {
    directIdVisible: byId.ok && !!byId.value,
    slugRoutingResolves: bySlugRouting.ok && Number(bySlugRouting.value) === Number(verseId),
    slugStillReserved: bySlugUniqueness.ok && !!bySlugUniqueness.value,
    inDiscovery: discover.ok && (discover.value || []).some((r) => Number(r.verse_id) === Number(verseId)),
    inMyVerses: mine.ok && [...(mine.value?.owned || []), ...(mine.value?.joined || [])]
      .some((r) => Number(r.verse_id) === Number(verseId)),
    readerRuntimeServes: reader.ok,
    showcaseRuntimeServes: showcase.ok,
    channelHubRowActive: raw.ok && !!raw.value && isActiveChannelHubRow(raw.value),
    inArchivedList: archivedList.ok && (archivedList.value?.verses || [])
      .some((r) => Number(r.verse_id) === Number(verseId)),
    rawStatus: raw.ok && raw.value ? raw.value.status : null,
  };
}

// ─────────────────────────────────────────────── verse 217 cleanup mode ──
if (has("--cleanup-217")) {
  const target = Number(arg("--verse") || 217);
  console.log(`\n── Discarding the V1 orphan (verse ${target}) ──\n`);
  const before = await verseModel.fetchVerseById(target, { includeTerminal: true });
  if (!before) {
    console.log(`  verse ${target} does not exist — nothing to do.`);
    process.exit(0);
  }
  console.log(`  before: slug=${before.slug} status=${before.status} owner=${before.owner_user_id}`);

  const result = await discardVerse({
    verseId: target,
    actorUserId: ownerId,
    origin: DISCARD_ORIGIN.OPERATOR_CLEANUP,
    detail: "V1 gate orphan: created then failed at the presentation step, no canonical config",
  });
  console.log(`  discard: ${JSON.stringify(result)}`);
  if (!result.ok) process.exit(1);

  const after = await readPathSnapshot({ verseId: target, slug: before.slug, ownerUserId: ownerId });
  console.log("\n  read paths after discard:");
  check("direct-ID fetch returns nothing", after.directIdVisible, false);
  check("slug no longer routes", after.slugRoutingResolves, false);
  check("slug stays reserved (uniqueness)", after.slugStillReserved, true);
  check("absent from discovery", after.inDiscovery, false);
  check("absent from My Verses", after.inMyVerses, false);
  check("NOT in the owner's archived list", after.inArchivedList, false);
  check("stored status", after.rawStatus, "discarded");

  console.log(`\n${failures === 0 ? "CLEANUP OK" : "CLEANUP FAILED"} — ${checks - failures}/${checks} checks passed\n`);
  process.exit(failures === 0 ? 0 : 1);
}

// ───────────────────────────────────────────── archive / restore round trip ──
const verseId = Number(arg("--verse"));
if (!Number.isInteger(verseId) || verseId <= 0) {
  console.error("A valid --verse <id> is required (or use --cleanup-217).");
  process.exit(2);
}

const subject = await verseModel.fetchVerseById(verseId, { includeTerminal: true });
if (!subject) {
  console.error(`verse ${verseId} not found`);
  process.exit(2);
}
const slug = subject.slug;
console.log(`\n── Lifecycle certification: verse ${verseId} (${slug}) ──\n`);

const before = await readPathSnapshot({ verseId, slug, ownerUserId: ownerId });
console.log("BEFORE (active):");
check("direct-ID fetch returns the Verse", before.directIdVisible, true);
check("slug routes to it", before.slugRoutingResolves, true);
check("appears in My Verses", before.inMyVerses, true);
check("not in the archived list", before.inArchivedList, false);
check("stored status", before.rawStatus, "active");

// ---- non-owner and unauthenticated rejection, at the authority ------------
console.log("\nAUTHORITY (refusals must write nothing):");
const nonOwner = await archiveVerse({ verseId, actorUserId: ownerId + 100000 });
check("a non-owner is refused", nonOwner.code, "not_verse_owner");
const anon = await archiveVerse({ verseId, actorUserId: null });
check("an unauthenticated actor is refused", anon.code, "invalid_actor");
const stillActive = await verseModel.fetchVerseById(verseId, { includeTerminal: true });
check("the Verse is untouched after both refusals", stillActive.status, "active");

// ---- archive --------------------------------------------------------------
console.log("\nARCHIVE:");
const archived = await archiveVerse({ verseId, actorUserId: ownerId, reason: "lifecycle certification" });
check("archive succeeded", archived.ok, true);
check("archive changed the status", archived.changed, true);

const during = await readPathSnapshot({ verseId, slug, ownerUserId: ownerId });
check("direct-ID fetch returns NOTHING", during.directIdVisible, false);
check("slug no longer routes", during.slugRoutingResolves, false);
check("slug stays reserved (uniqueness)", during.slugStillReserved, true);
check("absent from discovery", during.inDiscovery, false);
check("absent from My Verses", during.inMyVerses, false);
check("Reader runtime refuses to serve it", during.readerRuntimeServes, false);
check("Showcase runtime refuses to serve it", during.showcaseRuntimeServes, false);
check("Channel Hub sees a non-active row", during.channelHubRowActive, false);
check("IS in the owner's archived list", during.inArchivedList, true);
check("stored status", during.rawStatus, "archived");

const idempotent = await archiveVerse({ verseId, actorUserId: ownerId });
check("archiving again is an idempotent no-op", idempotent.changed, false);

// ---- restore --------------------------------------------------------------
console.log("\nRESTORE:");
const restored = await restoreVerse({ verseId, actorUserId: ownerId });
check("restore succeeded", restored.ok, true);
check("restore changed the status", restored.changed, true);

const after = await readPathSnapshot({ verseId, slug, ownerUserId: ownerId });
check("direct-ID fetch returns the Verse again", after.directIdVisible, true);
check("slug routes again", after.slugRoutingResolves, true);
check("back in My Verses", after.inMyVerses, true);
check("gone from the archived list", after.inArchivedList, false);
check("stored status", after.rawStatus, "active");

// ---- content survived -----------------------------------------------------
console.log("\nINTACT AFTER THE ROUND TRIP:");
const finalRow = await verseModel.fetchVerseById(verseId, { includeTerminal: true });
check("slug unchanged", finalRow.slug, subject.slug);
check("visibility unchanged", finalRow.visibility, subject.visibility);
check("template unchanged", finalRow.template_key, subject.template_key);
check("owner unchanged", Number(finalRow.owner_user_id), Number(subject.owner_user_id));
check("compiled payload unchanged",
  JSON.stringify(finalRow.compiled_payload) === JSON.stringify(subject.compiled_payload), true);
check("builder config unchanged",
  JSON.stringify(finalRow.builder_config) === JSON.stringify(subject.builder_config), true);

console.log(`\n${failures === 0 ? "CERTIFIED" : "FAILED"} — ${checks - failures}/${checks} checks passed\n`);
process.exit(failures === 0 ? 0 : 1);
