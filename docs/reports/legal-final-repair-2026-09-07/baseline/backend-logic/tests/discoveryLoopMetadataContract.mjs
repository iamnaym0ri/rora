// Discovery Loop recipe (media_social.discovery_loop) — Phase 1 backend/data
// contract.
// ----------------------------------------------------------------------------
// Pure-helper contract tests for verseArch/recipes/discoveryLoopMetadata.js.
//
// Covers (docs/parking3.md §"Tests Required"):
//   - normalizeDiscoveryLoopMetadata: create defaults, kind forcing, optional
//     title/caption, mediaType hint, prompt/drop slug pairs, tag arrays,
//     sourceType/sourceLabel/sourceUrl/credit, capturedAt/updatedAt,
//     manager-owned featured/pinned/sortIndex, unknown-field + rejected-score
//     stripping, caps.
//   - mergeDiscoveryLoopMetadata (update): preserve unspecified, override
//     specified, clear-by-empty, preserved capturedAt, manager-field guard.
//   - deriveDiscoveryLoopMediaType: video/gif/image/mixed/link/text_image/other.
//   - resolveDiscoveryLoopResourceIds: same-verse keep / cross-verse drop /
//     cover validation, injected fake listing fn (no DB), fail-closed.
//   - projectDiscoveryLoopMetadata: safe projection only; no URL/storage/score
//     leak; unknown fields stripped.
//   - buildDiscoveryLoopShareFields: title/caption/prompt/drop for posts; null
//     else; private resources never leak.
//   - isDiscoveryLoopManifest / isDiscoveryLoopRecipeInstance: guard logic.
//   - DISCOVERY_LOOP_FEED_V2 shape.
//
// No database connectivity required.

import {
  normalizeDiscoveryLoopMetadata,
  mergeDiscoveryLoopMetadata,
  deriveDiscoveryLoopMediaType,
  resolveDiscoveryLoopResourceIds,
  projectDiscoveryLoopMetadata,
  buildDiscoveryLoopShareFields,
  isDiscoveryLoopManifest,
  isDiscoveryLoopRecipeInstance,
  dedupeResourceIds,
  slugifyDiscoveryKey,
  DISCOVERY_LOOP_FEED_V2,
  DISCOVERY_LOOP_METADATA_LIMITS,
  DISCOVERY_LOOP_ALLOWED_SOURCE_TYPES,
  DISCOVERY_LOOP_ALLOWED_MEDIA_TYPES,
  DISCOVERY_LOOP_FIELD_KEYS,
  DISCOVERY_LOOP_KIND,
} from "../verseArch/recipes/discoveryLoopMetadata.js";

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}
function eq(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`); }
}

// ─── normalize (create): full field pass + unknown/rejected-key stripping ───
{
  const { discoveryLoop: d, errors } = normalizeDiscoveryLoopMetadata({
    kind: "media_post",
    title: "  Blue hour fit  ",
    caption: "  Shot on film.  ",
    mediaType: "IMAGE",
    promptLabel: "  Daily Fit Check  ",
    dropLabel: "  Summer Drop 2026!  ",
    tags: ["  Streetwear ", "streetwear", "BLUE", "", null, "blue"],
    moodTags: ["clean", "clean", "sharp"],
    interestTags: ["sneakers", "outerwear", "sneakers"],
    sourceType: "REMIX",
    sourceLabel: "  Shot by owner  ",
    sourceUrl: "https://example.com/a?b=1",
    credit: "  A. Rivera  ",
    capturedAt: "2026-01-02T03:04:05.000Z",
    featured: "true",
    pinned: 1,
    sortIndex: "3",
    resourceIds: ["r1", "r1", "r2", null, ""],
    coverResourceId: " c1 ",
    // hostile / deferred / unknown keys that must never survive:
    bogus: "drop-me",
    loopScore: 99,
    rankingScore: 88,
    personalizationScore: 1,
    viewerScore: 2,
    tasteVector: [0.1, 0.2],
    embedding: [1, 2, 3],
    clusterIds: ["c"],
    hiddenForUsers: [1],
    interestWeights: { a: 1 },
    profile: { taste: "x" },
    vector: [9],
    signals: { impressions: 3 },
  }, { mode: "create", isManager: true, nowIso: "2026-06-29T00:00:00.000Z" });

  eq("create: no errors", errors, []);
  eq("create: kind forced media_post", d.kind, DISCOVERY_LOOP_KIND);
  eq("create: title trimmed", d.title, "Blue hour fit");
  eq("create: caption trimmed", d.caption, "Shot on film.");
  eq("create: mediaType hint normalized", d.mediaType, "image");
  eq("create: promptKey derived from label", d.promptKey, "daily-fit-check");
  eq("create: promptLabel trimmed", d.promptLabel, "Daily Fit Check");
  eq("create: dropKey derived from label", d.dropKey, "summer-drop-2026");
  eq("create: dropLabel trimmed", d.dropLabel, "Summer Drop 2026!");
  eq("create: tags trimmed/deduped-ci/first-casing", d.tags, ["Streetwear", "BLUE"]);
  eq("create: moodTags deduped", d.moodTags, ["clean", "sharp"]);
  eq("create: interestTags deduped", d.interestTags, ["sneakers", "outerwear"]);
  eq("create: sourceType lowercased", d.sourceType, "remix");
  eq("create: sourceLabel trimmed", d.sourceLabel, "Shot by owner");
  eq("create: sourceUrl kept", d.sourceUrl, "https://example.com/a?b=1");
  eq("create: credit trimmed", d.credit, "A. Rivera");
  eq("create: capturedAt ISO", d.capturedAt, "2026-01-02T03:04:05.000Z");
  eq("create: updatedAt server-owned = now", d.updatedAt, "2026-06-29T00:00:00.000Z");
  eq("create: featured coerced (manager)", d.featured, true);
  eq("create: pinned coerced (manager)", d.pinned, true);
  eq("create: sortIndex coerced (manager)", d.sortIndex, 3);
  eq("create: resourceIds unique+clean", d.resourceIds, ["r1", "r2"]);
  eq("create: coverResourceId trimmed", d.coverResourceId, "c1");

  // rejected/unknown key stripping (structural)
  for (const bad of ["bogus", "loopScore", "rankingScore", "personalizationScore",
    "viewerScore", "tasteVector", "embedding", "clusterIds", "hiddenForUsers",
    "interestWeights", "profile", "vector", "signals"]) {
    assert(`create: rejected key '${bad}' stripped`, !(bad in d));
  }
  assert("create: only known keys present", Object.keys(d).every((k) => DISCOVERY_LOOP_FIELD_KEYS.includes(k)));
}

// ─── normalize (create): defaults when absent ──────────────────────────────
{
  const { discoveryLoop: d, errors } = normalizeDiscoveryLoopMetadata({}, { mode: "create", nowIso: "2026-06-29T00:00:00.000Z" });
  eq("create: no errors on empty", errors, []);
  eq("create: kind default", d.kind, "media_post");
  eq("create: title default null", d.title, null);
  eq("create: caption default null", d.caption, null);
  eq("create: mediaType default other", d.mediaType, "other");
  eq("create: promptKey default null", d.promptKey, null);
  eq("create: promptLabel default null", d.promptLabel, null);
  eq("create: dropKey default null", d.dropKey, null);
  eq("create: dropLabel default null", d.dropLabel, null);
  eq("create: tags default empty", d.tags, []);
  eq("create: moodTags default empty", d.moodTags, []);
  eq("create: interestTags default empty", d.interestTags, []);
  eq("create: sourceType default original", d.sourceType, "original");
  eq("create: sourceLabel default null", d.sourceLabel, null);
  eq("create: sourceUrl default null", d.sourceUrl, null);
  eq("create: credit default null", d.credit, null);
  eq("create: featured default false", d.featured, false);
  eq("create: pinned default false", d.pinned, false);
  eq("create: sortIndex default null", d.sortIndex, null);
  eq("create: resourceIds default empty", d.resourceIds, []);
  eq("create: coverResourceId default null", d.coverResourceId, null);
  eq("create: capturedAt defaults to now", d.capturedAt, "2026-06-29T00:00:00.000Z");
  eq("create: updatedAt defaults to now", d.updatedAt, "2026-06-29T00:00:00.000Z");
}

// ─── title / caption optional (no required-title error) ────────────────────
{
  const { discoveryLoop: d, errors } = normalizeDiscoveryLoopMetadata({ caption: "just a caption" }, { mode: "create" });
  eq("create: title optional → no error", errors, []);
  eq("create: title null when only caption", d.title, null);
  eq("create: caption kept", d.caption, "just a caption");
}

// ─── caps / clamping ────────────────────────────────────────────────────────
{
  const { discoveryLoop: d } = normalizeDiscoveryLoopMetadata({
    title: "T".repeat(500),
    caption: "C".repeat(5000),
    promptLabel: "P".repeat(500),
    dropLabel: "D".repeat(500),
    sourceLabel: "S".repeat(500),
    credit: "K".repeat(500),
    tags: Array.from({ length: 40 }, (_, i) => `tag${i}`),
    moodTags: Array.from({ length: 40 }, (_, i) => `mood${i}`),
    interestTags: Array.from({ length: 40 }, (_, i) => `int${i}`),
  }, { mode: "create" });
  eq("clamp: title capped 160", d.title.length, DISCOVERY_LOOP_METADATA_LIMITS.title);
  eq("clamp: caption capped 1200", d.caption.length, DISCOVERY_LOOP_METADATA_LIMITS.caption);
  eq("clamp: promptLabel capped 120", d.promptLabel.length, DISCOVERY_LOOP_METADATA_LIMITS.promptLabel);
  eq("clamp: dropLabel capped 120", d.dropLabel.length, DISCOVERY_LOOP_METADATA_LIMITS.dropLabel);
  eq("clamp: sourceLabel capped 160", d.sourceLabel.length, DISCOVERY_LOOP_METADATA_LIMITS.sourceLabel);
  eq("clamp: credit capped 200", d.credit.length, DISCOVERY_LOOP_METADATA_LIMITS.credit);
  eq("clamp: tags capped 16", d.tags.length, DISCOVERY_LOOP_METADATA_LIMITS.tags);
  eq("clamp: moodTags capped 8", d.moodTags.length, DISCOVERY_LOOP_METADATA_LIMITS.moodTags);
  eq("clamp: interestTags capped 16", d.interestTags.length, DISCOVERY_LOOP_METADATA_LIMITS.interestTags);

  const longTag = "z".repeat(80);
  const { discoveryLoop: b } = normalizeDiscoveryLoopMetadata({ tags: [longTag], moodTags: [longTag] }, {});
  eq("clamp: each tag capped 40", b.tags[0].length, DISCOVERY_LOOP_METADATA_LIMITS.tagLength);
  eq("clamp: each moodTag capped 40", b.moodTags[0].length, DISCOVERY_LOOP_METADATA_LIMITS.tagLength);

  const { discoveryLoop: c } = normalizeDiscoveryLoopMetadata({ promptKey: "x".repeat(200) }, {});
  assert("clamp: promptKey capped 80", c.promptKey.length <= DISCOVERY_LOOP_METADATA_LIMITS.promptKey);
}

// ─── prompt / drop derivation ──────────────────────────────────────────────
{
  const { discoveryLoop: a } = normalizeDiscoveryLoopMetadata({ promptKey: "custom-key", promptLabel: "Shown" }, {});
  eq("prompt: explicit key wins", a.promptKey, "custom-key");
  eq("prompt: explicit label kept", a.promptLabel, "Shown");

  const { discoveryLoop: b } = normalizeDiscoveryLoopMetadata({ promptKey: "only-key" }, {});
  eq("prompt: key without label → label null", b.promptLabel, null);
  eq("prompt: key kept", b.promptKey, "only-key");

  eq("slug: spaces→hyphen", slugifyDiscoveryKey("Daily Fit"), "daily-fit");
  eq("slug: strips punctuation", slugifyDiscoveryKey("A/B & C!!"), "a-b-c");
  eq("slug: empty", slugifyDiscoveryKey("   "), "");
}

// ─── sourceType enum ────────────────────────────────────────────────────────
{
  for (const t of DISCOVERY_LOOP_ALLOWED_SOURCE_TYPES) {
    eq(`sourceType: '${t}' kept`, normalizeDiscoveryLoopMetadata({ sourceType: t }, {}).discoveryLoop.sourceType, t);
  }
  eq("sourceType: unknown → other", normalizeDiscoveryLoopMetadata({ sourceType: "tweet" }, {}).discoveryLoop.sourceType, "other");
  eq("sourceType: empty → original default", normalizeDiscoveryLoopMetadata({ sourceType: "" }, {}).discoveryLoop.sourceType, "original");
}

// ─── mediaType hint normalization ──────────────────────────────────────────
{
  for (const t of DISCOVERY_LOOP_ALLOWED_MEDIA_TYPES) {
    eq(`mediaType hint '${t}' kept`, normalizeDiscoveryLoopMetadata({ mediaType: t }, {}).discoveryLoop.mediaType, t);
  }
  eq("mediaType: unknown hint → other", normalizeDiscoveryLoopMetadata({ mediaType: "hologram" }, {}).discoveryLoop.mediaType, "other");
}

// ─── sourceUrl validation ───────────────────────────────────────────────────
{
  eq("url: http ok", normalizeDiscoveryLoopMetadata({ sourceUrl: "http://x.com" }, {}).discoveryLoop.sourceUrl, "http://x.com");
  eq("url: https ok", normalizeDiscoveryLoopMetadata({ sourceUrl: "https://x.com/p" }, {}).discoveryLoop.sourceUrl, "https://x.com/p");

  const js = normalizeDiscoveryLoopMetadata({ sourceUrl: "javascript:alert(1)" }, {});
  assert("url: javascript: rejected", js.errors.some((e) => e.includes("sourceUrl")));
  eq("url: javascript: not stored", js.discoveryLoop.sourceUrl, null);

  const data = normalizeDiscoveryLoopMetadata({ sourceUrl: "data:text/html,x" }, {});
  assert("url: data: rejected", data.errors.some((e) => e.includes("sourceUrl")));

  const ftp = normalizeDiscoveryLoopMetadata({ sourceUrl: "ftp://x.com" }, {});
  assert("url: ftp: rejected", ftp.errors.some((e) => e.includes("sourceUrl")));

  const bad = normalizeDiscoveryLoopMetadata({ sourceUrl: "not a url" }, {});
  assert("url: malformed rejected", bad.errors.some((e) => e.includes("sourceUrl")));

  const empty = normalizeDiscoveryLoopMetadata({ sourceUrl: "   " }, {});
  eq("url: empty → null no error", [empty.discoveryLoop.sourceUrl, empty.errors.length], [null, 0]);
}

// ─── capturedAt: default / preserve / reject malformed explicit ────────────
{
  const { discoveryLoop: a } = mergeDiscoveryLoopMetadata(
    { kind: "media_post", capturedAt: "2025-01-01T00:00:00.000Z" },
    { caption: "edit" },
    { nowIso: "2030-01-01T00:00:00.000Z" }
  );
  eq("capturedAt: preserved on update", a.capturedAt, "2025-01-01T00:00:00.000Z");
  eq("capturedAt: updatedAt bumped on update", a.updatedAt, "2030-01-01T00:00:00.000Z");

  const { discoveryLoop: b } = mergeDiscoveryLoopMetadata(
    { kind: "media_post", capturedAt: "2025-01-01T00:00:00.000Z" },
    { capturedAt: "2026-05-05T00:00:00.000Z" }
  );
  eq("capturedAt: explicit change on update", b.capturedAt, "2026-05-05T00:00:00.000Z");

  const badc = normalizeDiscoveryLoopMetadata({ capturedAt: "not-a-date" }, { mode: "create" });
  assert("capturedAt: malformed explicit rejected", badc.errors.some((e) => e.includes("capturedAt")));
}

// ─── booleans / sortIndex coercion (manager context) ───────────────────────
{
  const ctx = { isManager: true };
  eq("featured: '1' → true", normalizeDiscoveryLoopMetadata({ featured: "1" }, ctx).discoveryLoop.featured, true);
  eq("featured: 'no' → false", normalizeDiscoveryLoopMetadata({ featured: "no" }, ctx).discoveryLoop.featured, false);
  eq("pinned: 0 → false", normalizeDiscoveryLoopMetadata({ pinned: 0 }, ctx).discoveryLoop.pinned, false);
  eq("sortIndex: 'abc' → null", normalizeDiscoveryLoopMetadata({ sortIndex: "abc" }, ctx).discoveryLoop.sortIndex, null);
  eq("sortIndex: 0 kept", normalizeDiscoveryLoopMetadata({ sortIndex: 0 }, ctx).discoveryLoop.sortIndex, 0);
  eq("sortIndex: -2 kept", normalizeDiscoveryLoopMetadata({ sortIndex: -2 }, ctx).discoveryLoop.sortIndex, -2);
  eq("sortIndex: Infinity → null", normalizeDiscoveryLoopMetadata({ sortIndex: Infinity }, ctx).discoveryLoop.sortIndex, null);
}

// ─── MANAGER-OWNED field enforcement ────────────────────────────────────────
{
  // create, manager: can set
  const mgr = normalizeDiscoveryLoopMetadata({ featured: true, pinned: true, sortIndex: 5 }, { mode: "create", isManager: true }).discoveryLoop;
  eq("role: manager create featured", mgr.featured, true);
  eq("role: manager create pinned", mgr.pinned, true);
  eq("role: manager create sortIndex", mgr.sortIndex, 5);

  // create, non-manager (default): stripped to defaults
  const mem = normalizeDiscoveryLoopMetadata({ featured: true, pinned: true, sortIndex: 5 }, { mode: "create" }).discoveryLoop;
  eq("role: member create cannot feature", mem.featured, false);
  eq("role: member create cannot pin", mem.pinned, false);
  eq("role: member create cannot sortIndex", mem.sortIndex, null);

  // explicit isManager:false is the same
  const memExplicit = normalizeDiscoveryLoopMetadata({ featured: true }, { mode: "create", isManager: false }).discoveryLoop;
  eq("role: explicit non-manager cannot feature", memExplicit.featured, false);

  // update, non-manager omits → existing manager values preserved
  const existing = { kind: "media_post", featured: true, pinned: true, sortIndex: 9 };
  const preserved = normalizeDiscoveryLoopMetadata({ caption: "x" }, { mode: "update", existingDiscoveryLoop: existing }).discoveryLoop;
  eq("role: member update preserves featured", preserved.featured, true);
  eq("role: member update preserves pinned", preserved.pinned, true);
  eq("role: member update preserves sortIndex", preserved.sortIndex, 9);

  // update, non-manager tries to overwrite → ignored, existing kept
  const attempt = normalizeDiscoveryLoopMetadata({ featured: false, pinned: false, sortIndex: 0 }, { mode: "update", existingDiscoveryLoop: existing }).discoveryLoop;
  eq("role: member update cannot clear featured", attempt.featured, true);
  eq("role: member update cannot clear pinned", attempt.pinned, true);
  eq("role: member update cannot change sortIndex", attempt.sortIndex, 9);

  // update, manager changes them
  const mgrUpdate = normalizeDiscoveryLoopMetadata({ featured: false, sortIndex: 1 }, { mode: "update", existingDiscoveryLoop: existing, isManager: true }).discoveryLoop;
  eq("role: manager update changes featured", mgrUpdate.featured, false);
  eq("role: manager update changes sortIndex", mgrUpdate.sortIndex, 1);
  eq("role: manager update preserves omitted pinned", mgrUpdate.pinned, true);
}

// ─── deriveDiscoveryLoopMediaType ──────────────────────────────────────────
{
  eq("derive: video kind", deriveDiscoveryLoopMediaType({ media: [{ kind: "video" }] }), "video");
  eq("derive: video mime", deriveDiscoveryLoopMediaType({ media: [{ type: "video/mp4" }] }), "video");
  eq("derive: video ext", deriveDiscoveryLoopMediaType({ media: [{ url: "https://x/clip.webm" }] }), "video");
  eq("derive: gif ext", deriveDiscoveryLoopMediaType({ media: [{ url: "https://x/a.gif" }] }), "gif");
  eq("derive: gif mime", deriveDiscoveryLoopMediaType({ media: [{ type: "image/gif" }] }), "gif");
  eq("derive: image kind", deriveDiscoveryLoopMediaType({ media: [{ kind: "image" }] }), "image");
  eq("derive: image ext", deriveDiscoveryLoopMediaType({ media: [{ url: "https://x/p.jpg" }] }), "image");
  eq("derive: mixed image+video", deriveDiscoveryLoopMediaType({ media: [{ kind: "image" }, { kind: "video" }] }), "mixed");
  eq("derive: link when url no media", deriveDiscoveryLoopMediaType({ media: [], sourceUrl: "https://x.com" }), "link");
  eq("derive: hint when no media/url", deriveDiscoveryLoopMediaType({ media: [], hint: "image" }), "image");
  eq("derive: text_image when text only", deriveDiscoveryLoopMediaType({ media: [], hasText: true }), "text_image");
  eq("derive: other fallback", deriveDiscoveryLoopMediaType({}), "other");
  eq("derive: media beats hint", deriveDiscoveryLoopMediaType({ media: [{ kind: "video" }], hint: "image" }), "video");
}

// ─── dedupeResourceIds helper ───────────────────────────────────────────────
{
  eq("dedupe: trims+uniques", dedupeResourceIds([" a ", "a", "b", "", null, "b"]), ["a", "b"]);
  eq("dedupe: non-array → []", dedupeResourceIds("nope"), []);
}

// ─── merge (update): preserve unspecified, change specified ─────────────────
{
  const existing = {
    kind: "media_post",
    title: "Original", caption: "orig cap", mediaType: "image",
    promptKey: "daily-fit", promptLabel: "Daily Fit",
    dropKey: "drop-a", dropLabel: "Drop A",
    tags: ["t1", "t2"], moodTags: ["m1"], interestTags: ["i1"],
    sourceType: "remix", sourceLabel: "Src", sourceUrl: "https://x.com", credit: "Cred",
    capturedAt: "2026-01-01T00:00:00.000Z",
    featured: true, pinned: false, sortIndex: 5,
    resourceIds: ["r1"], coverResourceId: "c1",
  };
  const { discoveryLoop: a, errors } = mergeDiscoveryLoopMetadata(existing, { caption: "New cap" }, { isManager: true });
  eq("update: no errors", errors, []);
  eq("update: title preserved", a.title, "Original");
  eq("update: caption changed", a.caption, "New cap");
  eq("update: mediaType preserved", a.mediaType, "image");
  eq("update: promptKey preserved", a.promptKey, "daily-fit");
  eq("update: promptLabel preserved", a.promptLabel, "Daily Fit");
  eq("update: dropLabel preserved", a.dropLabel, "Drop A");
  eq("update: tags preserved", a.tags, ["t1", "t2"]);
  eq("update: moodTags preserved", a.moodTags, ["m1"]);
  eq("update: interestTags preserved", a.interestTags, ["i1"]);
  eq("update: sourceType preserved", a.sourceType, "remix");
  eq("update: sourceUrl preserved", a.sourceUrl, "https://x.com");
  eq("update: credit preserved", a.credit, "Cred");
  eq("update: capturedAt preserved", a.capturedAt, "2026-01-01T00:00:00.000Z");
  eq("update: featured preserved", a.featured, true);
  eq("update: sortIndex preserved", a.sortIndex, 5);
  eq("update: resourceIds preserved", a.resourceIds, ["r1"]);
  eq("update: coverResourceId preserved", a.coverResourceId, "c1");
}

// ─── merge (update): clear-by-empty ────────────────────────────────────────
{
  const existing = {
    kind: "media_post", title: "T", caption: "had cap", tags: ["x"],
    moodTags: ["m"], interestTags: ["i"], resourceIds: ["r1", "r2"],
    coverResourceId: "c1", credit: "z", sourceLabel: "s",
    promptKey: "p", promptLabel: "P", dropKey: "d", dropLabel: "D",
  };
  const { discoveryLoop: a } = mergeDiscoveryLoopMetadata(existing, {
    caption: "", tags: [], moodTags: [], interestTags: [],
    resourceIds: [], coverResourceId: null, credit: "", sourceLabel: "",
    promptLabel: "", dropLabel: "",
  });
  eq("update: caption cleared", a.caption, null);
  eq("update: tags cleared", a.tags, []);
  eq("update: moodTags cleared", a.moodTags, []);
  eq("update: interestTags cleared", a.interestTags, []);
  eq("update: resourceIds cleared", a.resourceIds, []);
  eq("update: coverResourceId cleared", a.coverResourceId, null);
  eq("update: credit cleared", a.credit, null);
  eq("update: sourceLabel cleared", a.sourceLabel, null);
  eq("update: prompt cleared by empty label", [a.promptKey, a.promptLabel], [null, null]);
  eq("update: drop cleared by empty label", [a.dropKey, a.dropLabel], [null, null]);
  eq("update: title preserved on clear", a.title, "T");
}

// ─── resolveDiscoveryLoopResourceIds (injected fake model) ─────────────────
{
  const fakeList = async ({ verseId, resourceIds }) => {
    if (Number(verseId) !== 100) return [];
    const owned = new Set(["r1", "r2", "c1"]);
    return (resourceIds || []).filter((id) => owned.has(String(id))).map((id) => ({ id }));
  };

  const res = await resolveDiscoveryLoopResourceIds(
    { verseId: 100, resourceIds: ["r1", "r9", "r2", "ghost"], coverResourceId: "c1" },
    { listResourcesForVerse: fakeList }
  );
  eq("resources: valid same-verse kept (order preserved)", res.resourceIds, ["r1", "r2"]);
  eq("resources: cross-verse + missing dropped", res.droppedResourceIds.sort(), ["ghost", "r9"]);
  eq("resources: cover valid kept", res.coverResourceId, "c1");
  eq("resources: coverDropped false", res.coverDropped, false);

  const res2 = await resolveDiscoveryLoopResourceIds(
    { verseId: 100, resourceIds: ["r1"], coverResourceId: "r9" },
    { listResourcesForVerse: fakeList }
  );
  eq("resources: cross-verse cover dropped", res2.coverResourceId, null);
  eq("resources: coverDropped true", res2.coverDropped, true);

  const res3 = await resolveDiscoveryLoopResourceIds({ verseId: 100, resourceIds: [] }, { listResourcesForVerse: fakeList });
  eq("resources: empty short-circuits", res3, { resourceIds: [], coverResourceId: null, droppedResourceIds: [], coverDropped: false });

  const res4 = await resolveDiscoveryLoopResourceIds({ verseId: 100, resourceIds: ["r1", "r1", "r2"] }, { listResourcesForVerse: fakeList });
  eq("resources: duplicates deduped", res4.resourceIds, ["r1", "r2"]);

  // cap at 50
  const many = Array.from({ length: 80 }, (_, i) => `x${i}`);
  const res5 = await resolveDiscoveryLoopResourceIds({ verseId: 100, resourceIds: many }, { listResourcesForVerse: async () => [] });
  eq("resources: >50 capped in dropped list", res5.droppedResourceIds.length, 50);
}
{
  const throwingList = async () => { throw new Error("bad batch / invalid uuid"); };
  const res = await resolveDiscoveryLoopResourceIds(
    { verseId: 1, resourceIds: ["r1", "r2"], coverResourceId: "c1" },
    { listResourcesForVerse: throwingList }
  );
  eq("resources: fail-closed drops all", res.resourceIds, []);
  eq("resources: fail-closed dropped list", res.droppedResourceIds, ["r1", "r2"]);
  eq("resources: fail-closed cover null", res.coverResourceId, null);
  eq("resources: fail-closed coverDropped", res.coverDropped, true);
}
{
  let threw = false;
  try { await resolveDiscoveryLoopResourceIds({ verseId: 1, resourceIds: ["r1"] }, {}); }
  catch { threw = true; }
  assert("resources: missing listResourcesForVerse throws", threw);
}

// ─── projection (safe/stable, no leak) ─────────────────────────────────────
{
  const md = { discoveryLoop: {
    kind: "media_post", title: "T", caption: "C", mediaType: "image",
    promptKey: "pk", promptLabel: "PL", dropKey: "dk", dropLabel: "DL",
    tags: ["a", "b"], moodTags: ["m"], interestTags: ["i"],
    sourceType: "remix", sourceLabel: "SL", sourceUrl: "https://x.com",
    credit: "Cr", featured: true, pinned: true, sortIndex: 2,
    resourceIds: ["r1"], coverResourceId: "c1",
    capturedAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-02-02T00:00:00.000Z",
    // hostile leak attempts that must never survive projection:
    signedUrl: "https://leak/private.png?token=abc",
    storageKey: "rora-resource-private/secret",
    bucket: "rora-resource-private",
    resourceBody: "SECRET",
    loopScore: 99, rankingScore: 42, tasteVector: [1], profile: {}, signals: {}, vector: [1],
  } };
  const p = projectDiscoveryLoopMetadata(md);
  eq("project: title", p.title, "T");
  eq("project: caption", p.caption, "C");
  eq("project: mediaType", p.mediaType, "image");
  eq("project: promptLabel", p.promptLabel, "PL");
  eq("project: tags", p.tags, ["a", "b"]);
  eq("project: featured", p.featured, true);
  eq("project: sortIndex", p.sortIndex, 2);
  eq("project: resourceIds ids only", p.resourceIds, ["r1"]);
  eq("project: coverResourceId id only", p.coverResourceId, "c1");
  eq("project: updatedAt", p.updatedAt, "2026-02-02T00:00:00.000Z");
  assert("project: only safe keys", Object.keys(p).sort().join(",") ===
    "caption,capturedAt,coverResourceId,credit,dropKey,dropLabel,featured,interestTags,kind,mediaType,moodTags,pinned,promptKey,promptLabel,resourceIds,sortIndex,sourceLabel,sourceType,sourceUrl,tags,title,updatedAt");
  for (const bad of ["signedUrl", "storageKey", "bucket", "resourceBody", "loopScore", "rankingScore", "tasteVector", "profile", "signals", "vector"]) {
    assert(`project: no '${bad}' leak`, !(bad in p));
  }
}
{
  eq("project: non-loop → null", projectDiscoveryLoopMetadata({ primaryAesthetic: 5 }), null);
  eq("project: missing kind → null", projectDiscoveryLoopMetadata({ discoveryLoop: { title: "x" } }), null);
  eq("project: null metadata → null", projectDiscoveryLoopMetadata(null), null);
  const p = projectDiscoveryLoopMetadata({ discoveryLoop: { kind: "media_post", title: "T", caption: "", sourceLabel: "" } });
  eq("project: empty caption → null", p.caption, null);
  eq("project: empty sourceLabel → null", p.sourceLabel, null);
  eq("project: unknown persisted mediaType → other", projectDiscoveryLoopMetadata({ discoveryLoop: { kind: "media_post", mediaType: "weird" } }).mediaType, "other");
  eq("project: reader metadata → null", projectDiscoveryLoopMetadata({ reader: { kind: "work", title: "R" } }), null);
}

// ─── share builder ──────────────────────────────────────────────────────────
{
  eq("share: title+caption+prompt+drop", buildDiscoveryLoopShareFields({ discoveryLoop: { kind: "media_post", title: "Fit Check", caption: "blue hour", promptLabel: "Daily Fit", dropLabel: "Drop A", sourceLabel: "Owner", mediaType: "image" } }),
    { title: "Fit Check", summary: "blue hour", promptLabel: "Daily Fit", dropLabel: "Drop A", sourceLabel: "Owner", mediaType: "image" });
  eq("share: caption-only media post still enriches (fallback title upstream)", buildDiscoveryLoopShareFields({ discoveryLoop: { kind: "media_post", caption: "just a caption" } }),
    { title: null, summary: "just a caption", promptLabel: null, dropLabel: null, sourceLabel: null, mediaType: null });
  eq("share: prompt-only enriches", buildDiscoveryLoopShareFields({ discoveryLoop: { kind: "media_post", promptLabel: "Daily Fit" } }),
    { title: null, summary: null, promptLabel: "Daily Fit", dropLabel: null, sourceLabel: null, mediaType: null });
  eq("share: media-only (no text) → null", buildDiscoveryLoopShareFields({ discoveryLoop: { kind: "media_post", mediaType: "image" } }), null);
  eq("share: mediaType 'other' not exposed", buildDiscoveryLoopShareFields({ discoveryLoop: { kind: "media_post", title: "T", mediaType: "other" } }).mediaType, null);
  eq("share: non-loop → null", buildDiscoveryLoopShareFields({ primaryAesthetic: 1 }), null);
  eq("share: reader metadata → null", buildDiscoveryLoopShareFields({ reader: { kind: "work", title: "R" } }), null);
  // no private resource / signed-url fields ever appear in share output
  const s = buildDiscoveryLoopShareFields({ discoveryLoop: { kind: "media_post", title: "T", resourceIds: ["r1"], coverResourceId: "c1", signedUrl: "https://leak" } });
  assert("share: no resourceIds leak", !("resourceIds" in s));
  assert("share: no coverResourceId leak", !("coverResourceId" in s));
  assert("share: no signedUrl leak", !("signedUrl" in s));
}

// ─── guards ─────────────────────────────────────────────────────────────────
{
  assert("guard: discovery loop manifest", isDiscoveryLoopManifest({ recipe: { key: "discovery_loop" } }) === true);
  assert("guard: reader manifest is not discovery loop", isDiscoveryLoopManifest({ recipe: { key: "reader" } }) === false);
  assert("guard: showcase manifest is not discovery loop", isDiscoveryLoopManifest({ recipe: { key: "showcase_wall" } }) === false);
  assert("guard: atlas manifest is not discovery loop", isDiscoveryLoopManifest({ recipe: { key: "collection_atlas" } }) === false);
  assert("guard: null manifest", isDiscoveryLoopManifest(null) === false);
  assert("guard: missing recipe", isDiscoveryLoopManifest({}) === false);
  assert("guard: discovery loop recipe instance", isDiscoveryLoopRecipeInstance({ recipe_key: "discovery_loop", archetype_key: "media_social" }) === true);
  assert("guard: discovery loop key wrong archetype", isDiscoveryLoopRecipeInstance({ recipe_key: "discovery_loop", archetype_key: "gallery_showcase" }) === false);
  assert("guard: atlas key not discovery loop instance", isDiscoveryLoopRecipeInstance({ recipe_key: "collection_atlas", archetype_key: "boards_collections" }) === false);
}

// ─── DISCOVERY_LOOP_FEED_V2 shape ──────────────────────────────────────────
{
  eq("feedv2: shape", DISCOVERY_LOOP_FEED_V2, { contentFamily: "image_dominant", layoutFamily: "masonry", focusMode: "gallery" });
  assert("feedv2: frozen", Object.isFrozen(DISCOVERY_LOOP_FEED_V2));
  assert("feedv2: camelCase keys", Object.keys(DISCOVERY_LOOP_FEED_V2).join(",") === "contentFamily,layoutFamily,focusMode");
}

// ─── Report ─────────────────────────────────────────────────────────────────
if (failed > 0) {
  console.log(`Discovery Loop metadata contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Discovery Loop metadata contract — ${passed}/${passed} passed`);
