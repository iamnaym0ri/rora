// Discovery Loop frontend contract (media_social.discovery_loop, Phase 3).
//
// Two layers, no browser required:
//   A. Pure behavior test over the React/DOM-free media-post adapter
//      (rora-frontend/src/blocks/features/discovery-loop/discoveryLoopPost.js):
//      feed→signal precedence, resource-id safety, media-type derivation,
//      prompt/drop + tag mapping, counts, transparent lanes + readouts.
//   B. Source-wiring assertions that the DiscoveryLoopBlock + registry + full-
//      bleed allowlist + verseNav focus guard + fonts + copy ban are actually
//      present (Phase 3 acceptance gates).
//
// Run: cd backend-logic && node tests/discoveryLoopFrontendSourceContract.mjs

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  normalizeSignal, normalizeSignals, normalizeMediaType, normalizeSourceType,
  deriveMediaType, signalScore, readCounts, sortSignals, laneDiscover,
  laneFeatured, laneFresh, lanePrompt, laneSignals, laneTags, laneSignalsFor,
  readoutFor, totalVisibleSignals, collectLoopTags, collectPrompts, activePrompt,
  relatedSignals, hasPrompt, signalHasTag, slugifyKey, relativeAge, formatCaptured,
  DL_MEDIA_TYPES, DL_SOURCE_TYPES, DL_MEDIA_META, DL_SOURCE_META, DL_LANES,
} from "../../rora-frontend/src/blocks/features/discovery-loop/discoveryLoopPost.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FE = (p) => resolve(__dirname, "../../rora-frontend/src", p);
const ROOT = (p) => resolve(__dirname, "../../rora-frontend", p);

let passed = 0;
let failed = 0;
const failures = [];
function assert(name, cond) {
  if (cond) { passed += 1; }
  else { failed += 1; failures.push(name); console.error(`  ✗ ${name}`); }
}
function readIf(p) { return existsSync(p) ? readFileSync(p, "utf8") : ""; }

// ── A. Adapter behavior ─────────────────────────────────────────────────────

// 1. projection (post.discoveryLoop) preferred over raw metadata + generics.
const s1 = normalizeSignal({
  id: 700,
  discoveryLoop: {
    kind: "media_post", title: "Golden hour", caption: "Shot on film at dusk.",
    mediaType: "image", promptKey: "golden-hour", promptLabel: "Golden hour",
    dropKey: "week-3", dropLabel: "Week 3",
    tags: ["portrait", "Portrait"], moodTags: ["warm"], interestTags: ["film", "analog"],
    sourceType: "original", sourceLabel: "Own capture", sourceUrl: null, credit: "M. Ellison",
    featured: true, pinned: false, sortIndex: 2,
    resourceIds: ["r1", "r2"], coverResourceId: "rc-private",
    capturedAt: "2026-03-01T10:00:00Z", updatedAt: "2026-03-02T10:00:00Z",
  },
  metadata: { discoveryLoop: { title: "WRONG", caption: "WRONG" } },
  mediaUrls: ["https://cdn.test/a.jpg"],
  visibility: "public", author: { displayName: "M. Ellison", username: "mellison" },
  likeCount: 12, commentCount: 3, saveCount: 4, shareCount: 1, viewCount: 220, text: "cap",
});
assert("projection title wins", s1.title === "Golden hour");
assert("projection caption wins", s1.caption === "Shot on film at dusk.");
assert("mediaType from projection", s1.mediaType === "image");
assert("promptKey/promptLabel", s1.promptKey === "golden-hour" && s1.promptLabel === "Golden hour");
assert("dropKey/dropLabel", s1.dropKey === "week-3" && s1.dropLabel === "Week 3");
assert("interestTags mapped", s1.interestTags.length === 2 && s1.interestTags[0] === "film");
assert("tags deduped ci", s1.tags.length === 1 && s1.tags[0] === "portrait");
assert("moodTags mapped", s1.moodTags.length === 1 && s1.moodTags[0] === "warm");
assert("sourceType/label/credit", s1.sourceType === "original" && s1.sourceLabel === "Own capture" && s1.credit === "M. Ellison");
assert("featured coerced true", s1.featured === true);
assert("sortIndex numeric", s1.sortIndex === 2);
assert("resourceIds are ids only", s1.resourceIds.length === 2 && s1.resourceIds[0] === "r1");
assert("resourceCount derived", s1.resourceCount === 2);
assert("coverResourceId carried as id (not URL)", s1.coverResourceId === "rc-private" && !/^https?:/.test(s1.coverResourceId));
assert("coverUrl comes from media (no resource leak)", s1.coverUrl === "https://cdn.test/a.jpg");
assert("hasMedia + kind=media", s1.hasMedia === true && s1.kind === "media");
assert("id/postId stringified", s1.id === "700" && s1.postId === "700");
assert("author name + handle", s1.author.name === "M. Ellison" && s1.author.handle === "mellison");
assert("counts mapped", s1.counts.likes === 12 && s1.counts.comments === 3 && s1.counts.saves === 4 && s1.counts.shares === 1 && s1.counts.views === 220);
assert("signalScore computed from visible counters", s1.signalScore > 0);
assert("capturedAt/updatedAt carried", s1.capturedAt === "2026-03-01T10:00:00Z" && s1.updatedAt === "2026-03-02T10:00:00Z");

// 2. NO signed/private resource fields ever surface on the signal.
const leakKeys = ["signedUrl", "storageKey", "bucket", "storagePath", "loopScore", "rankingScore", "tasteVector", "embedding", "clusterIds", "profile"];
assert("signal never exposes signed/storage/score keys", leakKeys.every((k) => !(k in s1)));
assert("no personalization field on signal", !("personalizationScore" in s1) && !("viewerScore" in s1));

// 3. falls back to metadata.discoveryLoop when projection absent.
const s2 = normalizeSignal({
  id: 701,
  metadata: { discoveryLoop: { kind: "media_post", caption: "From metadata", interestTags: ["street"], mediaType: "gif" } },
  visibility: "members",
});
assert("metadata fallback caption", s2.caption === "From metadata");
assert("metadata fallback interestTag", s2.interestTags[0] === "street");
assert("visibility lowercased", s2.visibility === "members");

// 4. degraded generic fallback (no loop data at all) never crashes.
const s3 = normalizeSignal({ id: 702, text: "Just a caption line", visibility: "public" });
assert("generic fallback caption from text", s3.caption === "Just a caption line");
assert("generic fallback kind=textfirst (no media)", s3.kind === "textfirst" && s3.hasMedia === false);
assert("generic fallback empty resourceIds", s3.resourceIds.length === 0);
assert("generic fallback mediaType text_image", s3.mediaType === "text_image");

// 5. null / sparse input never throws.
assert("null post → null", normalizeSignal(null) === null);
assert("non-object → null", normalizeSignal("x") === null);
assert("empty object still yields stable signal", (() => { const s = normalizeSignal({ id: 1 }); return s && s.kind === "textfirst" && s.mediaType === "other"; })());

// 6. media-type coverage + derivation for image/video/gif/text_image/link/mixed/other.
assert("all media types have meta", DL_MEDIA_TYPES.every((t) => DL_MEDIA_META[t] && DL_MEDIA_META[t].icon && DL_MEDIA_META[t].label));
assert("all source types have meta", DL_SOURCE_TYPES.every((t) => DL_SOURCE_META[t] && DL_SOURCE_META[t].icon && DL_SOURCE_META[t].label));
assert("normalizeMediaType unknown→other", normalizeMediaType("wat") === "other");
assert("normalizeSourceType unknown→original", normalizeSourceType("wat") === "original");
assert("derive image from single media", deriveMediaType(null, ["a.jpg"], "", null) === "image");
assert("derive mixed from multiple media", deriveMediaType(null, ["a.jpg", "b.jpg"], "", null) === "mixed");
assert("derive gif by ext", deriveMediaType(null, ["a.gif"], "", null) === "gif");
assert("derive video by ext", deriveMediaType(null, ["a.mp4"], "", null) === "video");
assert("derive link from sourceUrl no media", deriveMediaType(null, [], "", "https://x.test") === "link");
assert("derive text_image from caption no media", deriveMediaType(null, [], "hi", null) === "text_image");
assert("derive other when nothing", deriveMediaType(null, [], "", null) === "other");
assert("projection video type carried without media", normalizeSignal({ id: 9, discoveryLoop: { kind: "media_post", caption: "c", mediaType: "video" } }).mediaType === "video");

// 7. counts read defensively (snake + camel), clamped ≥0; signalScore weighting.
const c = readCounts({ like_count: 5, comment_count: 2, save_count: 1, share_count: 3, view_count: 10 });
assert("counts read snake_case", c.likes === 5 && c.comments === 2 && c.saves === 1 && c.shares === 3 && c.views === 10);
assert("negative counts clamp to 0", readCounts({ likeCount: -4 }).likes === 0);
assert("signalScore = likes + 2c + 2s + 3sh + log(v+1)", Math.abs(signalScore({ likes: 5, comments: 2, saves: 1, shares: 3, views: 10 }) - (5 + 4 + 2 + 9 + Math.log(11))) < 1e-9);
assert("totalVisibleSignals sums raw counters", totalVisibleSignals({ likes: 1, comments: 2, saves: 3, shares: 4, views: 5 }) === 15);

// 8. slug + time helpers.
assert("slugifyKey", slugifyKey("Golden Hour!") === "golden-hour");
assert("relativeAge returns a string", typeof relativeAge(new Date().toISOString()) === "string");
assert("formatCaptured non-crash", typeof formatCaptured("2026-03-01") === "string");

// 9. LANES — transparent ordering over a fixture set.
const posts = [
  { id: 1, discoveryLoop: { kind: "media_post", caption: "Pinned", pinned: true, capturedAt: "2026-04-10", interestTags: ["film"] }, mediaUrls: ["1.jpg"], visibility: "public", likeCount: 1 },
  { id: 2, discoveryLoop: { kind: "media_post", caption: "Featured", featured: true, capturedAt: "2026-04-12", interestTags: ["street"] }, mediaUrls: ["2.jpg"], visibility: "public", likeCount: 2 },
  { id: 3, discoveryLoop: { kind: "media_post", caption: "Loud", capturedAt: "2026-04-08", promptLabel: "Golden hour", promptKey: "golden-hour" }, visibility: "public", likeCount: 40, commentCount: 10 },
  { id: 4, discoveryLoop: { kind: "media_post", caption: "Newest", capturedAt: "2026-04-20", interestTags: ["film"] }, mediaUrls: ["4.jpg"], visibility: "public" },
];
const sigs = normalizeSignals(posts);
assert("normalizeSignals maps all", sigs.length === 4);

const disc = laneDiscover(sigs);
assert("Discover: pinned first", disc[0].id === "1");
assert("Discover: featured second", disc[1].id === "2");
assert("Discover: then strongest visible signal (post 3, loud)", disc[2].id === "3");

const feat = laneFeatured(sigs);
assert("Featured: only featured/pinned", feat.length === 2 && feat.every((s) => s.featured || s.pinned));
assert("Featured: pinned before featured", feat[0].id === "1" && feat[1].id === "2");

const fresh = laneFresh(sigs);
assert("Fresh: newest first", fresh[0].id === "4" && fresh[fresh.length - 1].id === "3");

const pr = lanePrompt(sigs);
assert("Prompt: only prompt/drop posts", pr.length === 1 && pr[0].id === "3");

const sg = laneSignals(sigs);
assert("Signals: highest visible score first", sg[0].id === "3");

const tg = laneTags(sigs, "film");
assert("Tags: filters by selected tag", tg.length === 2 && tg.every((s) => signalHasTag(s, "film")));
assert("Tags: newest matching first", tg[0].id === "4");
assert("Tags: no tag returns all in recency order", laneTags(sigs, null).length === 4);

assert("laneSignalsFor dispatches featured", laneSignalsFor(sigs, "featured").length === 2);
assert("laneSignalsFor defaults to discover", laneSignalsFor(sigs, "unknown")[0].id === "1");
assert("sortSignals canonical (pinned→featured→newest)", sortSignals(sigs)[0].id === "1");

// 10. lanes never read a personalized/profile/vector field — a poisoned post
//     with fake score fields orders the same as without them.
const poisoned = normalizeSignals([
  { id: 10, discoveryLoop: { kind: "media_post", caption: "x", capturedAt: "2026-05-01" }, personalizationScore: 999, tasteVector: [1, 2, 3], score: 999 },
  { id: 11, discoveryLoop: { kind: "media_post", caption: "y", capturedAt: "2026-05-02" }, personalizationScore: 0 },
]);
assert("lanes ignore injected personalization/vector fields", laneDiscover(poisoned)[0].id === "11" && laneFresh(poisoned)[0].id === "11");

// 11. readouts are honest (no personalized language, restate visible facts).
assert("readout Featured", readoutFor(feat[1], "featured") === "Featured by owner");
assert("readout Pinned", readoutFor(feat[0], "featured") === "Pinned by owner");
assert("readout Fresh has age or fallback", /Fresh/.test(readoutFor(fresh[0], "fresh")));
assert("readout Prompt uses label", readoutFor(pr[0], "prompt") === "Golden hour");
assert("readout Signals counts visible", /signals?$/.test(readoutFor(sg[0], "signals")));
assert("readout Tags names the tag", readoutFor(tg[0], "tags", "film") === "Tagged #film");
assert("readout Discover honest (pinned)", readoutFor(disc[0], "discover") === "Pinned by owner");
const READOUT_STR = DL_LANES.map((l) => readoutFor(sigs[0], l.key, "film")).join(" | ");
assert("no forbidden word in any readout", !/for you|personali|adaptive|learns from you|tailored|based on your/i.test(READOUT_STR));

// 12. cross-signal derivations.
assert("collectLoopTags distinct + counted", collectLoopTags(sigs).some((t) => t.tag.toLowerCase() === "film" && t.count === 2));
assert("collectPrompts finds prompt", collectPrompts(sigs).length === 1 && collectPrompts(sigs)[0].label === "Golden hour");
assert("activePrompt returns latest", activePrompt(sigs) && activePrompt(sigs).label === "Golden hour");
assert("relatedSignals same tag exclude self", relatedSignals(sigs, sigs.find((s) => s.id === "1")).some((r) => r.id === "4"));
assert("hasPrompt true for prompt post", hasPrompt(sigs.find((s) => s.id === "3")) === true);
assert("hasPrompt false for plain post", hasPrompt(sigs.find((s) => s.id === "4")) === false);

// ── B. Source wiring (Phase 3 acceptance gates) ─────────────────────────────
const block = readIf(FE("blocks/features/discoveryLoopBlock.jsx"));
const composer = readIf(FE("blocks/features/discovery-loop/DiscoveryLoopComposer.jsx"));
const detail = readIf(FE("blocks/features/discovery-loop/DiscoveryLoopDetail.jsx"));
const adapter = readIf(FE("blocks/features/discovery-loop/discoveryLoopPost.js"));
const kit = readIf(FE("blocks/features/discovery-loop/discoveryLoopKit.jsx"));
const css = readIf(FE("verse-discovery-loop.css"));
const blockPayload = readIf(FE("blocks/blockPayload.js"));
const verseJsx = readIf(FE("Verse.jsx"));
const verseNav = readIf(FE("verseNav.jsx"));
const indexHtml = readIf(ROOT("index.html"));

assert("DiscoveryLoopBlock registered in blockPayload", blockPayload.includes("discoveryLoop:") && blockPayload.includes("DiscoveryLoopBlock"));
assert("blockPayload still registers Reader/Showcase/Atlas", blockPayload.includes("readerArchive:") && blockPayload.includes("showcaseWall:") && blockPayload.includes("collectionAtlas:"));
assert("discoveryLoop full-bleed allowlisted in Verse.jsx", verseJsx.includes('"discoveryLoop"'));
assert("Verse.jsx still bleed-lists Reader/Showcase/Atlas", verseJsx.includes('"readerArchive"') && verseJsx.includes('"showcaseWall"') && verseJsx.includes('"collectionAtlas"'));
assert("block imports the media-post adapter", block.includes("discoveryLoopPost"));
assert("block uses normalizeSignals", block.includes("normalizeSignals"));
assert("block fetches the feed", block.includes("/verses/feed"));
assert("block passes image_dominant content family", block.includes("image_dominant"));
assert("block lists verse.library resources", block.includes('scope_type: "verse"'));
assert("block opens resources via Resource Core access", block.includes("getResourceAccess"));
assert("block captures focusPostId at mount", block.includes("focusPostId") && block.includes("initialFocus"));
assert("composer sends meta.discoveryLoop on create", composer.includes("discoveryLoop") && composer.includes("/verses/aesthetic/posts/create"));
assert("composer forces image_dominant/masonry/gallery", composer.includes("image_dominant") && composer.includes("masonry") && composer.includes("gallery"));
assert("verseNav focus guard includes discovery_loop", verseNav.includes('=== "discovery_loop"'));
assert("index.html loads Archivo display font", indexHtml.includes("Archivo"));
assert("index.html loads Space Mono readout font", indexHtml.includes("Space+Mono") || indexHtml.includes("Space Mono"));

// full-bleed + Signal Room CSS namespace present.
assert("CSS scopes everything under .dl root", css.includes(".dl {") || css.includes(".dl{"));
assert("CSS has the mosaic + tuner + signal rail", css.includes(".dl-mosaic") && css.includes(".dl-tuner") && css.includes(".dl-signalrail"));
assert("CSS has How-this-loop-ranks card + tile + detail", css.includes(".dl-ranks") && css.includes(".dl-tile") && css.includes(".dl-detail"));
assert("CSS pins svg flex-shrink (collapse trap)", css.includes(".dl svg") && css.includes("flex-shrink"));
assert("CSS frees height chain for :has(.dl)", css.includes(":has(.dl)"));

// ── C. Copy audit (no forbidden adaptive/personalized user-facing copy) ─────
const FORBIDDEN = [
  /for you/i, /personali[sz]/i, /adaptive/i, /learns? from you/i, /ai feed/i,
  /tailored to you/i, /based on your taste/i, /based on your aesthetic/i,
  /recommended for you/i, /the algorithm knows/i,
];
// Strip line comments before auditing product copy: the ban itself is discussed
// in headers/comments, which is allowed; only real user-facing strings must be clean.
function stripComments(src) {
  return src.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
}
// A banned concept may appear ONLY in a negation — parking3 REQUIRES the honest
// disclaimer "It does not secretly personalize your feed." So we drop any
// sentence that mentions a banned root while ALSO negating it, then flag anything
// left. An affirmative claim ("We personalize your feed") has no negator → caught.
const BANNED_ROOT = /personali[sz]|for you|adaptive|tailored|learns? from you|based on your|ai feed|recommended for you/i;
const NEGATOR = /\b(no|not|never|without|doesn|does\s?not)\b|n[’'`]t/i;
function stripHonestDenials(src) {
  return src
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !(NEGATOR.test(sentence) && BANNED_ROOT.test(sentence)))
    .join(" ");
}
for (const [name, src] of [["block", block], ["composer", composer], ["detail", detail], ["kit", kit], ["adapter", adapter]]) {
  const code = stripHonestDenials(stripComments(src));
  for (const rx of FORBIDDEN) {
    assert(`copy audit: ${name} makes no affirmative /${rx.source}/ claim`, !rx.test(code));
  }
}
assert("block ships the honest anti-personalization line", block.includes("doesn’t secretly personalize") || block.includes("does not secretly personalize"));

// ── D. Adaptive / vector guardrails (block does not reach adaptive endpoints) ─
assert("block calls no signal endpoint", !/\/signals?\b/i.test(block) && !block.includes("/verses/feed/signals"));
assert("block calls no vector endpoint", !/vector|embedding|knn/i.test(stripComments(block)));
assert("block adds no new non-existent loop route", !/\/verses\/[a-z-]*loop/i.test(block));
assert("no resource-pack registry work in block", !block.includes("resourcePackRegistry") && !block.includes("registerResourcePack"));

// ── E. Phase 6 — Fresh-User UX / visual polish / device hardening gates ──────

// E1. The inline-span ellipsis no-op is fixed: a related/attached title clamps
//     with display:block (else a long title clips hard against the panel edge).
assert("P6: .dl-res .rt .rn truncates as a block (ellipsis is a no-op on an inline span)",
  /\.dl-res \.rt \.rn\s*\{[^}]*display:\s*block[^}]*text-overflow:\s*ellipsis/.test(css));

// E2. Broken/missing media degrades gracefully (onError → text-first card) in
//     BOTH the tile (block) and the media detail — never a broken-image glyph.
assert("P6: tile handles a broken image via onError fallback", /onError=\{\(\)\s*=>\s*setImgFailed\(true\)\}/.test(block) && block.includes("showImg"));
assert("P6: detail handles a broken image via onError fallback", /onError=\{\(\)\s*=>\s*setImgFailed\(true\)\}/.test(detail) && detail.includes("showImg"));

// E3. ESC closes the note modal, then the detail / setup view (composer excluded
//     so typed work is never discarded).
assert("P6: block closes note/detail on Escape", block.includes('"Escape"') && block.includes('addEventListener("keydown"'));

// E4. Icon-only tile controls (feature / pin / share) carry accessible labels.
assert("P6: owner feature/pin chips have aria-labels", block.includes("Feature this post") && block.includes("Pin this post"));
assert("P6: tile share control has an aria-label", block.includes('aria-label="Share this post"'));

// E5. Exactly one mobile compose FAB: the standalone floating .dl-fab render was
//     removed from the block (the tab-bar's raised center button is the CTA).
assert("P6: block no longer renders a standalone floating .dl-fab", !block.includes('className="dl-fab"'));
assert("P6: tab-bar keeps a labelled compose button", block.includes('aria-label="Add media"'));

// E6. Accessibility CSS: a visible keyboard focus ring + reduced-motion honoring.
assert("P6: CSS defines a visible :focus-visible ring", css.includes(":focus-visible") && /focus-visible[\s\S]*outline:2px solid var\(--sig\)/.test(css));
assert("P6: CSS honors prefers-reduced-motion", css.includes("prefers-reduced-motion"));

// E7. Phone detail stage is capped so metadata peeks above the fold.
assert("P6: phone detail stage min-height is capped", /\.dl\[data-bp="phone"\] \.dl-detail \.stage\{[^}]*min-height/.test(css));

// E8. Suppression copy stays plain (viewer-scoped hide, no learning claim), and
//     the ranker/adaptive machinery is NOT imported into the surface.
assert("P6: hide copy is plain 'Hidden for you'", block.includes("Hidden for you"));
assert("P6: block does not import the guarded ranking service", !/discoveryLoopRankingService|DISCOVERY_LOOP_RANKING/i.test(block));
assert("P6: block surfaces no raw rank score / reason field", !/rankScore|rankingScore|rankReason|reasonCode|debugRank/i.test(block));

// E9. Responsive breakpoints remain scoped under .dl (never global) — phone and
//     tablet layout is driven by the data-bp attribute, not a bare media query.
assert("P6: responsive layout is scoped to .dl[data-bp=…]", css.includes('.dl[data-bp="phone"]') && css.includes('.dl[data-bp="tablet"]'));

// ── report ──────────────────────────────────────────────────────────────────
if (failed) {
  console.error(`\ndiscoveryLoopFrontendSourceContract: ${passed} passed, ${failed} FAILED`);
  console.error(failures.map((f) => `  - ${f}`).join("\n"));
  process.exit(1);
}
console.log(`discoveryLoopFrontendSourceContract: ${passed}/${passed} passed`);
