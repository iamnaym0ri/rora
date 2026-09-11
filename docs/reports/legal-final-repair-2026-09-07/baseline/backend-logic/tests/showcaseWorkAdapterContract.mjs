// Showcase frontend work-adapter contract (Phase 3).
//
// Pure-node contract over
// rora-frontend/src/blocks/features/showcase/showcaseWork.js (the module is
// React/DOM-free by design). Proves the feed→work normalization precedence,
// featured/ordering selection, series faceting/grouping, and — critically —
// that coverResourceId is never resolved into a URL. No browser required.
//
// Run: cd backend-logic && node tests/showcaseWorkAdapterContract.mjs

import {
  normalizeWork, normalizeWorks, sortWorks, featuredWork, featuredWorks,
  buildSeriesFacets, worksForSeries, groupWorksBySeries, slugifySeries,
  mediumYearLine, collectMediaUrls,
} from "../../rora-frontend/src/blocks/features/showcase/showcaseWork.js";

let passed = 0;
let failed = 0;
function assert(name, cond) {
  if (cond) { passed += 1; }
  else { failed += 1; console.error(`  ✗ ${name}`); }
}

// 1. Top-level showcase projection is preferred over raw metadata + generics.
const w1 = normalizeWork({
  id: 501,
  showcase: {
    kind: "work", title: "Tidewrack I", statement: "Salt study.", medium: "Oil on linen",
    year: "2024", series: "Tidewrack", credits: "Studio X", featured: true,
    displayOrder: 2, publishedAt: "2026-06-01T00:00:00Z",
    resourceIds: ["r1", "r2"], coverResourceId: "rc-private",
    client: "Gallery A", location: "Berlin", dimensions: "120×90cm", processNote: "Glazed.",
  },
  metadata: { showcase: { title: "WRONG", series: "WRONG" } },
  mediaUrls: ["https://cdn.test/a.jpg", "https://cdn.test/b.jpg"],
  visibility: "public", createdAt: "2026-05-01T00:00:00Z",
  author: { displayName: "M. Arden" }, text: "caption text",
});
assert("projection title wins over metadata + caption", w1.title === "Tidewrack I");
assert("projection statement", w1.statement === "Salt study.");
assert("projection medium/year", w1.medium === "Oil on linen" && w1.year === "2024");
assert("projection series + slug", w1.series === "Tidewrack" && w1.seriesKey === "tidewrack");
assert("projection credits/client/location/dims/process",
  w1.credits === "Studio X" && w1.client === "Gallery A" && w1.location === "Berlin" &&
  w1.dimensions === "120×90cm" && w1.processNote === "Glazed.");
assert("projection featured coerced true", w1.featured === true);
assert("projection displayOrder numeric", w1.displayOrder === 2);
assert("projection publishedAt over createdAt", w1.publishedAt === "2026-06-01T00:00:00Z");
assert("resourceIds are ids only", w1.resourceIds.length === 2 && w1.resourceIds[0] === "r1");
assert("coverResourceId carried as id", w1.coverResourceId === "rc-private");
assert("author resolved", w1.author.name === "M. Arden");
assert("id stringified", w1.id === "501");

// 2. coverResourceId is NEVER turned into a coverUrl (no private-resource leak).
assert("coverUrl comes from media, not coverResourceId",
  w1.coverUrl === "https://cdn.test/a.jpg" && !String(w1.coverUrl).includes("rc-private"));
const wNoMedia = normalizeWork({ id: 1, showcase: { title: "T", coverResourceId: "secret-id" } });
assert("no media → empty coverUrl (cover id never resolved)",
  wNoMedia.coverUrl === "" && wNoMedia.mediaUrls.length === 0 && wNoMedia.coverResourceId === "secret-id");

// 3. Raw metadata.showcase fallback when no top-level projection.
const w2 = normalizeWork({
  id: 2, metadata: { showcase: { kind: "work", title: "Meta Work", series: "Notes" } },
  createdAt: "2026-01-01T00:00:00Z",
});
assert("raw metadata.showcase used", w2.title === "Meta Work" && w2.series === "Notes");

// 4. Generic post fallback (no showcase metadata at all).
const w3 = normalizeWork({
  id: 3, title: "", text: "A caption first line\n\nmore",
  media: [{ url: "https://cdn.test/c.jpg" }], visibility: "followers",
  createdAt: "2026-02-02T00:00:00Z",
});
assert("title falls back to caption first line", w3.title === "A caption first line");
assert("media[] extracted", w3.coverUrl === "https://cdn.test/c.jpg");
assert("publishedAt falls back to createdAt", w3.publishedAt === "2026-02-02T00:00:00Z");
assert("not featured by default", w3.featured === false);
assert("displayOrder null by default", w3.displayOrder === null);
assert("untitled when nothing", normalizeWork({ id: 9 }).title === "Untitled work");

// 5. normalizeWorks drops idless rows.
const list = normalizeWorks([{ id: 1, showcase: { title: "A" } }, { showcase: { title: "no id" } }, null]);
assert("normalizeWorks keeps only id rows", list.length === 1);

// 6. Ordering: featured first → displayOrder asc → publishedAt desc.
const works = normalizeWorks([
  { id: "a", showcase: { title: "A", publishedAt: "2026-01-01T00:00:00Z" } },
  { id: "b", showcase: { title: "B", featured: true, displayOrder: 5, publishedAt: "2026-02-01T00:00:00Z" } },
  { id: "c", showcase: { title: "C", featured: true, displayOrder: 1, publishedAt: "2026-03-01T00:00:00Z" } },
  { id: "d", showcase: { title: "D", publishedAt: "2026-06-01T00:00:00Z" } },
]);
assert("featured come first, by displayOrder asc", sortWorks(works).map((w) => w.id).join(",") === "c,b,d,a");
assert("featuredWork = lowest-order featured", featuredWork(works).id === "c");
assert("featuredWorks filtered + ordered", featuredWorks(works).map((w) => w.id).join(",") === "c,b");
// fallback hero when none featured
const noneFeatured = normalizeWorks([
  { id: "x", showcase: { title: "X", publishedAt: "2026-01-01T00:00:00Z" } },
  { id: "y", showcase: { title: "Y", publishedAt: "2026-09-01T00:00:00Z" } },
]);
assert("featuredWork falls back to newest when none featured", featuredWork(noneFeatured).id === "y");

// 7. Series facets + filtering + grouping.
const seriesWorks = normalizeWorks([
  { id: "1", showcase: { title: "a", series: "Tidewrack" } },
  { id: "2", showcase: { title: "b", series: "Tidewrack" } },
  { id: "3", showcase: { title: "c", series: "Field" } },
  { id: "4", showcase: { title: "d" } },
]);
const facets = buildSeriesFacets(seriesWorks);
assert("series facets exclude works without a series", facets.length === 2);
assert("series facet Tidewrack count = 2", facets[0].seriesKey === "tidewrack" && facets[0].count === 2);
assert("worksForSeries filters by key", worksForSeries(seriesWorks, "field").length === 1);
assert("worksForSeries all returns everything", worksForSeries(seriesWorks, "all").length === 4);
const lanes = groupWorksBySeries(seriesWorks);
assert("grouping yields 2 named lanes + 1 ungrouped lane", lanes.length === 3);
assert("ungrouped lane is last + has empty key", lanes[lanes.length - 1].seriesKey === "" && lanes[lanes.length - 1].works.length === 1);

// 8. helpers.
assert("slugifySeries lowercases + hyphenates", slugifySeries("Tide Wrack!") === "tide-wrack");
assert("slugifySeries empty → ''", slugifySeries("   ") === "");
assert("mediumYearLine joins both", mediumYearLine({ medium: "Oil", year: "2024" }) === "Oil · 2024");
assert("mediumYearLine single part no separator", mediumYearLine({ medium: "Oil", year: "" }) === "Oil");
assert("collectMediaUrls dedupes", collectMediaUrls({ mediaUrls: ["u", "u", "v"] }).join(",") === "u,v");

const total = passed + failed;
console.log(`Showcase Work Adapter contract — ${passed}/${total} passed`);
if (failed) process.exit(1);
