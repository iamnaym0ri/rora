import assert from "node:assert/strict";

import {
  candidateIdFromTrustedEventContext,
  isRecommendableSelfVerse,
  normalizePredefinedCandidate,
  normalizeSelfVerseCandidate,
  predefinedCandidateId,
  selfVerseCandidateId,
} from "../roraArch/contracts/recommendationCandidateV2.js";
import { joinVerseSchema } from "../roraArch/schemas/joinVerseSchema.js";

const selfRow = {
  verse_id: 42,
  owner_user_id: 7,
  slug: "quiet-machines",
  template_key: "aesthetic_club",
  visibility: "public",
  status: "active",
  is_predefined: false,
  governance: { roraCanRecommend: true },
  builder_config: {
    name: "Quiet Machines",
    description: "Notes on systems that do not announce themselves",
    tone: "archival",
    features: { boards: true, chat_room: false },
  },
  compiled_payload: {
    name: "Quiet Machines",
    manifest: {
      recipe: { key: "reader", variant: { key: "field_notes" }, mode: { key: "editorial" } },
      runtime: { archetype: "reader", defaultSurface: "feed" },
    },
  },
  created_at: "2026-08-20T00:00:00.000Z",
};
const recipe = {
  verse_id: 42,
  recipe_key: "reader",
  archetype_key: "reader",
  variant_key: "field_notes",
  mode_key: "editorial",
  starter_key: "notes",
  status: "active",
};

assert.equal(predefinedCandidateId("Aesthetics"), "predefined:aesthetics");
assert.equal(selfVerseCandidateId(42), "verse:42");
assert.equal(isRecommendableSelfVerse(selfRow, recipe), true);

for (const patch of [
  { visibility: "invite_only" },
  { visibility: "unlisted" },
  { status: "archived" },
  { is_predefined: true },
  { governance: { roraCanRecommend: false } },
]) {
  assert.equal(isRecommendableSelfVerse({ ...selfRow, ...patch }, recipe), false);
}
assert.equal(isRecommendableSelfVerse(selfRow, { ...recipe, status: "archived" }), false);

const normalizedSelf = normalizeSelfVerseCandidate(selfRow, recipe, {
  memberCount: 8,
  contentCount: 11,
  viewCount: 90,
  likeCount: 4,
});
assert.equal(normalizedSelf.candidateId, "verse:42");
assert.equal(normalizedSelf.verseType, "quiet-machines");
assert.equal(normalizedSelf.templateKey, "aesthetic_club");
assert.equal(normalizedSelf.recipeKey, "reader");
assert.equal(normalizedSelf.previewPath, "/main/quiet-machines/preview");

const aesthetics = normalizePredefinedCandidate({
  verseKey: "aesthetics",
  displayName: "Aesthetic Verse",
  description: "A visual creator community",
  status: "beta",
  isEnabled: true,
  isPublic: true,
  tags: ["visual", "style", "creative"],
}, null);
assert.equal(aesthetics.candidateId, "predefined:aesthetics");
assert.equal(aesthetics.previewPath, "/main/aesthetics/preview");
assert.equal(normalizePredefinedCandidate({
  verseKey: "anime",
  status: "coming_soon",
  isEnabled: true,
  isPublic: true,
}, null), null);

const metadata = new Map([["aesthetics", {}]]);
assert.equal(candidateIdFromTrustedEventContext({
  verse_key: "aesthetic_club",
  context: {
    candidateId: "verse:999999",
    verseInstance: { isPredefined: false, verseId: 42 },
  },
}, metadata), "verse:42");
assert.equal(candidateIdFromTrustedEventContext({
  verse_key: "aesthetics",
  context: {
    candidateId: "verse:999999",
    verseInstance: { isPredefined: true, templateKey: "aesthetics" },
  },
}, metadata), "predefined:aesthetics");
assert.equal(candidateIdFromTrustedEventContext({
  verse_key: "aesthetic_club",
  context: { candidateId: "verse:999999" },
}, metadata), null);
assert.equal(candidateIdFromTrustedEventContext({ verse_key: "aesthetics", context: {} }, metadata), "predefined:aesthetics");

const joinPayload = joinVerseSchema.parse({ verseType: "aesthetic_club", verseId: "42" });
assert.deepEqual(joinPayload, { verseType: "aesthetic_club", verseId: 42 });
assert.equal(joinVerseSchema.safeParse({ verseType: "aesthetic_club", verseId: -1 }).success, false);

console.log("recommendation V2 candidate contract: ok");
