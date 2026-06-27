// Reader frontend work-adapter contract (Phase 3).
//
// Pure-node contract over rora-frontend/src/blocks/features/reader/readerWork.js
// (the module is React/DOM-free by design). Proves the feed→work normalization
// fallbacks, featured/latest selection, and topic faceting that the Reader
// archive UI depends on — without a browser.
//
// Run: cd backend-logic && node tests/readerWorkAdapterContract.mjs

import {
  normalizeWork, normalizeWorks, latestWork, featuredWorks,
  buildTopicFacets, worksForTopic, slugifyTopic, sortByPublished,
} from "../../rora-frontend/src/blocks/features/reader/readerWork.js";

let passed = 0;
let failed = 0;
function assert(name, cond) {
  if (cond) { passed += 1; }
  else { failed += 1; console.error(`  ✗ ${name}`); }
}

// 1. Full reader projection is preferred.
const w1 = normalizeWork({
  id: 101,
  reader: {
    kind: "work", title: "On Quiet Archives", excerpt: "An essay.", topic: "Essays",
    topicKey: "essays", featured: true, publishedAt: "2026-06-01T00:00:00Z",
    resourceIds: ["r1", "r2"], coverResourceId: "rc", sourceLabel: "Vol. 1",
  },
  hashtags: ["misc"], visibility: "public", createdAt: "2026-05-01T00:00:00Z",
  author: { displayName: "A. Curator" }, text: "Body text here.",
});
assert("projection title wins", w1.title === "On Quiet Archives");
assert("projection topic/topicKey", w1.topic === "Essays" && w1.topicKey === "essays");
assert("projection featured coerced", w1.featured === true);
assert("projection resourceIds", w1.resourceIds.length === 2 && w1.resourceIds[0] === "r1");
assert("projection publishedAt over createdAt", w1.publishedAt === "2026-06-01T00:00:00Z");
assert("projection sourceLabel", w1.sourceLabel === "Vol. 1");
assert("author resolved", w1.author.name === "A. Curator");
assert("id stringified", w1.id === "101");

// 2. Raw metadata.reader fallback when no top-level projection.
const w2 = normalizeWork({
  id: 2, metadata: { reader: { kind: "work", title: "Meta Title", topic: "Notes" } },
  createdAt: "2026-01-01T00:00:00Z",
});
assert("raw metadata.reader used", w2.title === "Meta Title" && w2.topic === "Notes");

// 3. Generic post fallbacks (no reader metadata at all).
const w3 = normalizeWork({
  id: 3, title: "", text: "First line is the title\n\nSecond paragraph.",
  hashtags: ["fieldwork"], visibility: "followers", createdAt: "2026-02-02T00:00:00Z",
});
assert("title falls back to first line", w3.title === "First line is the title");
assert("topic falls back to first hashtag", w3.topic === "fieldwork");
assert("excerpt derived from text", w3.excerpt.length > 0);
assert("publishedAt falls back to createdAt", w3.publishedAt === "2026-02-02T00:00:00Z");
assert("not featured by default", w3.featured === false);

// 4. Unfiled when nothing to file under.
const w4 = normalizeWork({ id: 4, text: "x", createdAt: "2026-03-03T00:00:00Z" });
assert("topic defaults to Unfiled", w4.topic === "Unfiled" && w4.topicKey === "unfiled");

// 5. normalizeWorks drops idless rows.
const list = normalizeWorks([{ id: 1, reader: { title: "A" } }, { text: "no id" }, null]);
assert("normalizeWorks keeps only id rows", list.length === 1);

// 6. latest / featured.
const works = normalizeWorks([
  { id: "a", reader: { title: "A", publishedAt: "2026-01-01T00:00:00Z" } },
  { id: "b", reader: { title: "B", publishedAt: "2026-06-01T00:00:00Z", featured: true } },
  { id: "c", reader: { title: "C", publishedAt: "2026-03-01T00:00:00Z", featured: true } },
]);
assert("latestWork is newest", latestWork(works).id === "b");
assert("featuredWorks filtered + sorted", featuredWorks(works).map((w) => w.id).join(",") === "b,c");
assert("sortByPublished newest first", sortByPublished(works)[0].id === "b");

// 7. Topic facets: presets always present (even at 0), discovered appended, counts correct.
const facetWorks = normalizeWorks([
  { id: "1", reader: { title: "x", topic: "Papers" } },
  { id: "2", reader: { title: "y", topic: "Papers" } },
  { id: "3", reader: { title: "z", topic: "Field Notes" } },
]);
const facets = buildTopicFacets(facetWorks, ["Papers", "Sources"]);
const papers = facets.find((f) => f.topicKey === "papers");
const sources = facets.find((f) => f.topicKey === "sources");
const fieldNotes = facets.find((f) => f.topicKey === "field-notes");
assert("preset Papers count = 2", papers && papers.count === 2);
assert("preset Sources present at 0", sources && sources.count === 0);
assert("discovered Field Notes appended", fieldNotes && fieldNotes.count === 1);

// 8. worksForTopic filter.
assert("worksForTopic all", worksForTopic(facetWorks, "all").length === 3);
assert("worksForTopic papers", worksForTopic(facetWorks, "papers").length === 2);

// 9. slugifyTopic edge cases.
assert("slugify lowercases + hyphenates", slugifyTopic("Field Notes!") === "field-notes");
assert("slugify empty → unfiled", slugifyTopic("   ") === "unfiled");

const total = passed + failed;
console.log(`Reader Work Adapter contract — ${passed}/${total} passed`);
if (failed) process.exit(1);
