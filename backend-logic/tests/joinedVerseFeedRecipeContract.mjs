import assert from "node:assert/strict";
import {
  listJoinedVerseFeedProfiles,
  projectFeedV2Semantics,
  projectJoinedVerseRecipeContent,
  resolveJoinedVerseFeedProfile,
} from "../roraArch/contracts/joinedVerseFeed.js";
import { buildContentPacket } from "../roraArch/contracts/contentPacket.js";
import { resolveRenderer } from "../roraArch/contracts/rendererRegistry.js";
import {
  buildJoinedVerseBundles,
  joinedVerseBundleKey,
} from "../../rora-frontend/src/main/feed/joinedVerseBundles.js";

let assertions = 0;
function check(message, fn) {
  fn();
  assertions += 1;
  process.stdout.write(`✓ ${message}\n`);
}

const nativeRecipes = ["reader", "showcase_wall", "collection_atlas", "discovery_loop"];
for (const recipeKey of nativeRecipes) {
  check(`${recipeKey} is a native post-backed feed recipe`, () => {
    const profile = resolveJoinedVerseFeedProfile({ recipeKey });
    assert.equal(profile.feedEligible, true);
    assert.notEqual(profile.rendererId, "GenericPacketCard");
    assert.ok(profile.contentKind);
  });
}

for (const [recipeKey, reason] of [
  ["channel_hub", "communication_surface"],
  ["hearth", "presence_surface"],
  ["open_hours", "ritual_surface"],
]) {
  check(`${recipeKey} is excluded as a non-scroll surface`, () => {
    const profile = resolveJoinedVerseFeedProfile({ recipeKey });
    assert.equal(profile.feedEligible, false);
    assert.equal(profile.exclusionReason, reason);
  });
}

check("unknown future post-backed recipe degrades to a generic visible card", () => {
  const profile = resolveJoinedVerseFeedProfile({ recipeKey: "future_recipe" });
  assert.equal(profile.feedEligible, true);
  assert.equal(profile.rendererId, "GenericPacketCard");
  assert.equal(profile.recipeKey, "future_recipe");
});

check("legacy Aesthetic content retains its native profile", () => {
  const profile = resolveJoinedVerseFeedProfile({ verseKey: "aesthetics", isPredefined: true });
  assert.equal(profile.contentKind, "aesthetic_post");
  assert.equal(profile.layout, "masonry");
});

check("Reader metadata projection exposes safe native fields only", () => {
  const projected = projectJoinedVerseRecipeContent("reader", {
    reader: {
      kind: "work",
      title: "A Field Note",
      excerpt: "A quiet summary.",
      topic: "Research",
      resourceIds: ["res-1"],
      internalDraftSecret: "must-not-project",
    },
  });
  assert.equal(projected.title, "A Field Note");
  assert.deepEqual(projected.resourceIds, ["res-1"]);
  assert.equal("internalDraftSecret" in projected, false);
});

check("Feed V2 semantic columns are projected without changing row contracts", () => {
  assert.deepEqual(projectFeedV2Semantics({
    content_family: "text_only",
    layout_family: "column",
    focus_mode: "reader",
    composition_mode: null,
  }), {
    contentFamily: "text_only",
    layoutFamily: "column",
    focusMode: "reader",
    compositionMode: null,
  });
});

check("content packet carries exact self-Verse and recipe identity", () => {
  const packet = buildContentPacket({
    verseKey: "aesthetic_club",
    verseName: "Longform Room",
    verseId: 91,
    slug: "longform-room",
    templateKey: "aesthetic_club",
    recipeKey: "reader",
    isSelfVerse: true,
    contentId: 11,
    contentType: "aesthetic_club_post",
    contentKind: "reader_work",
  });
  assert.equal(packet.verse.verseId, 91);
  assert.equal(packet.verse.slug, "longform-room");
  assert.equal(packet.verse.recipeKey, "reader");
  assert.equal(packet.verse.isSelfVerse, true);
  assert.equal(packet.content.contentKind, "reader_work");
});

for (const [recipeKey, expectedRenderer] of [
  ["reader", "ReaderWorkCard"],
  ["showcase_wall", "ShowcaseWorkCard"],
  ["collection_atlas", "CollectionAtlasEntryCard"],
  ["discovery_loop", "DiscoveryLoopSignalCard"],
]) {
  check(`${recipeKey} resolves its Main-owned renderer for media and text`, () => {
    assert.equal(resolveRenderer(recipeKey, "post", "standard")?.rendererId, expectedRenderer);
    assert.equal(resolveRenderer(recipeKey, "media", "standard")?.rendererId, expectedRenderer);
  });
}

function packet({ id, verseId, verseName, recipeKey, contentKind, layout, createdAt }) {
  return {
    packetId: `packet-${id}`,
    verse: { verseId, verseName, slug: `verse-${verseId}`, recipeKey, isSelfVerse: true },
    content: { contentId: id, contentKind },
    payload: {
      extra: {
        feedPresentation: {
          recipeKey,
          contentKind,
          rendererId: "Renderer",
          bundleLabel: `${recipeKey} content`,
          itemLabel: "item",
          layout,
        },
      },
    },
    meta: { createdAt },
  };
}

const aestheticRows = Array.from({ length: 10 }, (_, index) => packet({
  id: `a-${index}`,
  verseId: 10,
  verseName: "Aesthetic Room",
  recipeKey: "aesthetics",
  contentKind: "aesthetic_post",
  layout: "masonry",
  createdAt: `2026-08-24T12:${String(59 - index).padStart(2, "0")}:00Z`,
}));
const readerRows = Array.from({ length: 2 }, (_, index) => packet({
  id: `r-${index}`,
  verseId: 20,
  verseName: "Reader Room",
  recipeKey: "reader",
  contentKind: "reader_work",
  layout: "column",
  createdAt: `2026-08-24T11:0${index}:00Z`,
}));
const showcaseRows = Array.from({ length: 3 }, (_, index) => packet({
  id: `s-${index}`,
  verseId: 30,
  verseName: "Gallery Room",
  recipeKey: "showcase_wall",
  contentKind: "showcase_work",
  layout: "gallery",
  createdAt: `2026-08-24T10:0${index}:00Z`,
}));

check("bundles show a handful per Verse/type before the dominant remainder", () => {
  const bundles = buildJoinedVerseBundles([...aestheticRows, ...readerRows, ...showcaseRows]);
  assert.deepEqual(bundles.map((bundle) => [bundle.verse.verseId, bundle.packets.length, bundle.isRemainder]), [
    [10, 4, false],
    [20, 2, false],
    [30, 3, false],
    [10, 6, true],
  ]);
});

check("two self-Verses sharing aesthetic_club never collapse into one bundle", () => {
  assert.notEqual(joinedVerseBundleKey(aestheticRows[0]), joinedVerseBundleKey(readerRows[0]));
});

check("default self-Verse priority resolves by instance id", () => {
  const bundles = buildJoinedVerseBundles([...aestheticRows.slice(0, 2), ...readerRows], { preferredVerseId: 20 });
  assert.equal(bundles[0].verse.verseId, 20);
});

check("catalog exposes all seven current recipe participation decisions", () => {
  assert.equal(listJoinedVerseFeedProfiles().length, 7);
});

process.stdout.write(`\nJoined-Verse Feed recipe contract: ${assertions} assertions passed.\n`);

