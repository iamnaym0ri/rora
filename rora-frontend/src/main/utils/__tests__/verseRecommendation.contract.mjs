import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  buildRecommendationEntries,
  MAX_VERSE_RECOMMENDATIONS,
  recommendationCandidateId,
  recommendationEventContext,
  recommendationFeedbackPayload,
  recommendationJoinPayload,
  recommendationLikeRequest,
  recommendationLikeStateKey,
  recommendationPreviewPath,
  recommendationVerseKey,
  shouldActivateRecommendationKey,
  shouldActivateRecommendationPointer,
  updateRecommendationLikeSet,
} from "../verseRecommendation.js";

const selfVerse = {
  candidateId: "verse:42",
  verseId: 42,
  verseType: "quiet-machines",
  slug: "quiet-machines",
  templateKey: "aesthetic_club",
  recipeKey: "channel_hub",
  isPredefined: false,
  previewPath: "/main/quiet-machines/preview",
};

assert.equal(recommendationCandidateId(selfVerse), "verse:42");
assert.equal(recommendationVerseKey(selfVerse), "quiet-machines");
assert.equal(recommendationPreviewPath(selfVerse), "/main/quiet-machines/preview");
assert.deepEqual(recommendationJoinPayload(selfVerse), {
  verseType: "aesthetic_club",
  verseId: 42,
});
assert.equal(recommendationLikeStateKey(selfVerse), "verse:42");
assert.deepEqual(recommendationLikeRequest(selfVerse), {
  url: "/rora/main/profile/verses/42/like",
  payload: null,
});
assert.deepEqual(recommendationEventContext(selfVerse, {
  source: "hub",
  bucket: "likelyNext",
  rank: 1,
}), {
  source: "hub",
  bucket: "likelyNext",
  rank: 1,
  candidateId: "verse:42",
  verseId: 42,
  slug: "quiet-machines",
  templateKey: "aesthetic_club",
  recipeKey: "channel_hub",
  isPredefined: false,
});
assert.deepEqual(recommendationFeedbackPayload(selfVerse, "Dismiss"), {
  candidateId: "verse:42",
  verseId: 42,
  slug: "quiet-machines",
  templateKey: "aesthetic_club",
  recipeKey: "channel_hub",
  isPredefined: false,
  verseType: "aesthetic_club",
  action: "dismiss",
});

const predefined = {
  candidate_id: "predefined:aesthetics",
  verse_id: 7,
  verseType: "aesthetics",
  slug: "aesthetics",
  template_key: "aesthetics",
  recipe_key: "aesthetics",
  is_predefined: true,
};
assert.equal(recommendationCandidateId(predefined), "predefined:aesthetics");
assert.equal(recommendationPreviewPath(predefined), "/main/aesthetics/preview");
assert.deepEqual(recommendationJoinPayload(predefined), {
  verseType: "aesthetics",
  verseId: 7,
});
assert.equal(recommendationLikeStateKey(predefined), "aesthetics");
assert.deepEqual(recommendationLikeRequest(predefined), {
  url: "/rora/main/verses/like",
  payload: { verseKey: "aesthetics" },
});
assert.deepEqual(recommendationEventContext(predefined, { source: "hub", action: "like" }), {
  source: "hub",
  action: "like",
  candidateId: "predefined:aesthetics",
  verseId: 7,
  slug: "aesthetics",
  templateKey: "aesthetics",
  recipeKey: "aesthetics",
  isPredefined: true,
});

const legacyPredefined = { verseType: "anime" };
assert.equal(recommendationCandidateId(legacyPredefined), "predefined:anime");
assert.equal(recommendationPreviewPath(legacyPredefined), "/main/anime/preview");

const unsafeSuppliedPath = {
  ...selfVerse,
  previewPath: "https://example.invalid/not-rora",
  slug: "safe-slug",
};
assert.equal(
  recommendationPreviewPath(unsafeSuppliedPath),
  "/main/safe-slug/preview",
  "non-canonical server paths must fall back to the canonical slug route",
);

const orderedCandidates = [
  { candidateId: "verse:101", verseId: 101, verseType: "first", slug: "first", isPredefined: false, heroImageUrl: null },
  { candidateId: "verse:102", verseId: 102, verseType: "second", slug: "second", isPredefined: false, heroImageUrl: "/best-art.jpg" },
  { candidateId: "verse:103", verseId: 103, verseType: "third", slug: "third", isPredefined: false },
  { candidateId: "verse:104", verseId: 104, verseType: "fourth", slug: "fourth", isPredefined: false },
  { candidateId: "verse:105", verseId: 105, verseType: "fifth", slug: "fifth", isPredefined: false },
  { candidateId: "verse:106", verseId: 106, verseType: "sixth", slug: "sixth", isPredefined: false },
];
const entries = buildRecommendationEntries({
  likelyNext: orderedCandidates,
  friendRelevant: [orderedCandidates[1], orderedCandidates[5]],
  recommended: [...orderedCandidates].reverse(),
});
assert.equal(entries.length, MAX_VERSE_RECOMMENDATIONS, "Verse Hub must render at most five recommendations");
assert.deepEqual(
  entries.map((entry) => entry.identityKey),
  ["verse:101", "verse:102", "verse:103", "verse:104", "verse:105"],
  "backend ranking must survive artwork differences and duplicate secondary buckets",
);
assert.deepEqual(
  entries.map((entry) => entry.rank),
  [1, 2, 3, 4, 5],
  "displayed analytics ranks must remain the backend bucket ranks",
);
assert.deepEqual(buildRecommendationEntries({ likelyNext: orderedCandidates }, 0), []);

const initiallyLiked = new Set(["aesthetics"]);
const selfLiked = updateRecommendationLikeSet(initiallyLiked, selfVerse, true);
assert.deepEqual([...selfLiked], ["aesthetics", "verse:42"], "self likes must use candidate identity");
assert.deepEqual([...initiallyLiked], ["aesthetics"], "like state transitions must not mutate prior React state");
const selfUnliked = updateRecommendationLikeSet(selfLiked, selfVerse, false);
assert.deepEqual([...selfUnliked], ["aesthetics"], "self unlikes must remove only that instance identity");
const predefinedUnliked = updateRecommendationLikeSet(selfUnliked, predefined, false);
assert.deepEqual([...predefinedUnliked], [], "predefined unlikes must retain the legacy Verse-key contract");

const card = {};
const nestedButton = {};
assert.equal(shouldActivateRecommendationPointer({ currentTarget: card, target: { closest: () => card } }), true);
assert.equal(shouldActivateRecommendationPointer({ currentTarget: card, target: { closest: () => nestedButton } }), false);
assert.equal(shouldActivateRecommendationKey({ currentTarget: card, target: card, key: "Enter" }), true);
assert.equal(shouldActivateRecommendationKey({ currentTarget: card, target: card, key: " " }), true);
assert.equal(shouldActivateRecommendationKey({ currentTarget: card, target: nestedButton, key: "Enter" }), false);
assert.equal(shouldActivateRecommendationKey({ currentTarget: card, target: card, key: "Escape" }), false);

const versesSection = await readFile(new URL("../../sections/VersesSection.jsx", import.meta.url), "utf8");
assert.match(
  versesSection,
  /emitVerseClick\(\{[\s\S]*?context:\s*recommendationEventContext/,
  "recommendation activation must emit a canonical click event",
);
assert.match(
  versesSection,
  /onClick=\{\(event\) => \{[\s\S]*?shouldActivateRecommendationPointer\(event\)[\s\S]*?activateRecommendationPreview\(entry, \{ ui: "card" \}\)/,
  "desktop pointer activation must use the canonical preview action",
);
assert.match(
  versesSection,
  /onKeyDown=\{\(event\) => \{[\s\S]*?shouldActivateRecommendationKey\(event\)[\s\S]*?activateRecommendationPreview\(entry, \{ ui: "card" \}\)/,
  "Enter and Space activation must use the canonical preview action",
);
assert.match(
  versesSection,
  /onPrimary:\s*\(\) => \(joined \? enterVerse\(verse, \{ ui: "card" \}\) : activateRecommendationPreview\(entry, \{ ui: "phone_card" \}\)\)/,
  "phone primary action enters joined Verses and opens the canonical preview for nonmembers",
);
assert.match(
  versesSection,
  /request\.payload == null[\s\S]*?axios\.post\(request\.url\)[\s\S]*?axios\.post\(request\.url, request\.payload\)/,
  "self and predefined recommendations must use their respective Like transports",
);
assert.match(
  versesSection,
  /setLikesSet\(\(prev\) => updateRecommendationLikeSet\(prev, verse, liked\)\)/,
  "Like responses must update canonical local state for both like and unlike",
);

console.log("Verse recommendation activation contract — passed");
