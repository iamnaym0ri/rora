import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [model, orchestrator, snapshot, events, hub, profileLikes, createService] = await Promise.all([
  read("../roraArch/models/recommendationV2Model.js"),
  read("../roraArch/services/recommendationV2Service.js"),
  read("../roraArch/services/recommendationService.js"),
  read("../roraArch/services/verseEventService.js"),
  read("../roraArch/services/verseHubService.js"),
  read("../roraArch/services/profileVerseLibraryService.js"),
  read("../verseArch/verseService.js"),
]);

assert.match(model, /\.eq\("is_predefined", false\)[\s\S]*?\.eq\("status", "active"\)[\s\S]*?\.eq\("visibility", "public"\)[\s\S]*?\.contains\("governance", \{ roraCanRecommend: true \}\)/);
assert.match(model, /getCollaborativeMembershipData\([\s\S]*?excludedUserIds/);
assert.match(orchestrator, /getBidirectionalBlockedIds\(uid\)/);
assert.match(orchestrator, /excludedCandidateIds\.add\(selfVerseCandidateId\(verseId\)\)/);
assert.match(orchestrator, /source: "joined"/);
assert.match(orchestrator, /source: "created"/);
assert.match(orchestrator, /selectDiverseRecommendations\(scored, V2_RECOMMENDATION_LIMIT\)/);

assert.match(snapshot, /buildRecommendationV2\(\{/);
assert.match(snapshot, /const recommendedVerses = v2Result\.recommendations/);
assert.match(snapshot, /v2: v2Result\.meta/);

assert.match(events, /const candidateId = verseCtx\.isPredefined === true/);
assert.match(events, /\.\.\.\(context \|\| \{\}\),\s*candidateId,\s*verseInstance: verseCtx/);
assert.match(events, /invalidateSnapshotCache\(userId\)/);

assert.match(hub, /await recordSuccessfulJoin\("joinVerse"\)/);
assert.match(hub, /This Verse requires an invite/);
assert.doesNotMatch(hub, /if \(existing\) \{[\s\S]{0,160}recordEventSafe/);
assert.match(profileLikes, /eventType: liked \? "like" : "unlike"/);
assert.match(createService, /Ownership is an immediate V2 taste seed[\s\S]*?invalidateSnapshotCache\(userId\)/);

console.log("recommendation V2 integration contract: ok");
