import assert from "node:assert/strict";
import {
  ACTIVITY_AUDIENCE,
  canViewActivityRule,
  normalizeActivityAllowedUserIds,
  resolveProfileActivityPrivacy,
  toProfilePrivacyFields,
} from "../roraArch/contracts/activityPrivacy.js";
import { buildAggregatedProfile } from "../roraArch/contracts/profilePrivacy.js";

const legacy = resolveProfileActivityPrivacy({
  legacyPrivacy: {
    verse_activity_visibility: "friends",
    friends_activity_visibility: "self",
  },
});
assert.equal(legacy.verse.visibility, ACTIVITY_AUDIENCE.FRIENDS);
assert.equal(legacy.friends.visibility, ACTIVITY_AUDIENCE.SELF);

const specific = resolveProfileActivityPrivacy({
  mainSettings: {
    privacy: {
      verseActivityVisibility: "specific",
      verseActivityAllowedUserIds: [22, "22", 31, -4, null],
      friendsActivityVisibility: "public",
    },
  },
  legacyPrivacy: {
    verse_activity_visibility: "self",
    friends_activity_visibility: "self",
  },
});
assert.deepEqual(specific.verse.allowedUserIds, [22, 31]);
assert.equal(specific.friends.visibility, ACTIVITY_AUDIENCE.PUBLIC);

assert.equal(canViewActivityRule({ ownerUserId: 9, viewerUserId: 9, viewerRelation: "self", rule: specific.verse }), true);
assert.equal(canViewActivityRule({ ownerUserId: 9, viewerUserId: 22, viewerRelation: "outsider", rule: specific.verse }), true);
assert.equal(canViewActivityRule({ ownerUserId: 9, viewerUserId: 23, viewerRelation: "friend", rule: specific.verse }), false);
assert.equal(canViewActivityRule({ ownerUserId: 9, viewerUserId: null, viewerRelation: "outsider", rule: specific.friends }), true);
assert.equal(canViewActivityRule({
  ownerUserId: 9,
  viewerUserId: 23,
  viewerRelation: "friend",
  rule: { visibility: "friends", allowedUserIds: [] },
}), true);

assert.deepEqual(normalizeActivityAllowedUserIds([2, "2", 4, 0, "x"]), [2, 4]);
assert.deepEqual(toProfilePrivacyFields(specific), {
  verse_activity_visibility: "specific",
  verse_activity_allowed_user_ids: [22, 31],
  friends_activity_visibility: "public",
  friends_activity_allowed_user_ids: [],
});

const profileBase = {
  user: { id: 9, username: "owner" },
  profile: {
    privacy_settings: {
      ...toProfilePrivacyFields(specific),
      connector_activity_visibility: "self",
    },
  },
  viewerRelation: "outsider",
  verseActivity: { sessionPresence: { state: "active" } },
  friendsActivity: { recentActivity: [] },
};
const allowedAggregate = buildAggregatedProfile({ ...profileBase, viewerUserId: 22 });
assert.ok(allowedAggregate.activity?.verseActivity);
assert.ok(allowedAggregate.activity?.friendsActivity);
const deniedAggregate = buildAggregatedProfile({ ...profileBase, viewerUserId: 23 });
assert.equal(deniedAggregate.activity?.verseActivity, undefined);
assert.ok(deniedAggregate.activity?.friendsActivity);

console.log("profile activity privacy contract: ok");
