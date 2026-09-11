import assert from "node:assert/strict";

import { projectProfileFriendIdsForViewer } from "../roraArch/contracts/profilePrivacy.js";
import {
  buildVersePreviewPath,
  resolveVersePreviewReturn,
} from "../../rora-frontend/src/main/utils/versePreviewRoute.js";

assert.equal(buildVersePreviewPath("reader-room"), "/main/reader-room/preview");

const profileReturn = resolveVersePreviewReturn({
  versePreviewOrigin: {
    kind: "profile",
    path: "/profile/missMakim4?tab=verses",
    verseId: "42",
    scrollTop: 860,
    cardOffset: 112,
  },
});
assert.equal(profileReturn.to, "/profile/missMakim4?tab=verses");
assert.equal(profileReturn.replace, true);
assert.equal(profileReturn.state.profilePreviewReturn.verseId, "42");
assert.equal(profileReturn.state.profilePreviewReturn.scrollTop, 860);
assert.equal(profileReturn.state.profilePreviewReturn.cardOffset, 112);

const libraryReturn = resolveVersePreviewReturn(null);
assert.deepEqual(libraryReturn, {
  to: "/main/verses",
  replace: false,
  state: { openVerseLibrary: true },
});
assert.equal(
  resolveVersePreviewReturn({
    versePreviewOrigin: { kind: "profile", path: "https://malicious.example/profile/user" },
  }).to,
  "/main/verses",
);

assert.deepEqual(
  projectProfileFriendIdsForViewer({
    profileUserId: 10,
    viewerUserId: 10,
    profileFriendIds: [11, 12, 12, null, "bad"],
  }),
  [11, 12],
);
assert.deepEqual(
  projectProfileFriendIdsForViewer({
    profileUserId: 10,
    viewerUserId: 20,
    profileFriendIds: [20, 30, 40, 50],
    viewerFriendIds: [10, 30, 50, 60],
  }),
  [30, 50],
);
assert.deepEqual(
  projectProfileFriendIdsForViewer({
    profileUserId: 10,
    viewerUserId: null,
    profileFriendIds: [30, 40],
    viewerFriendIds: [30, 40],
  }),
  [],
);

process.stdout.write("profile preview return + mutual friends contract: ok\n");
