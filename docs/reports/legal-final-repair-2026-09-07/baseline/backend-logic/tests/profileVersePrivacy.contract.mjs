import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  canViewAtVisibility,
  normalizeProfileVisibility,
  resolveProfileVisibility,
} from "../roraArch/contracts/profileVisibility.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(here, "..");
const repoRoot = path.resolve(backendRoot, "..");

assert.equal(canViewAtVisibility({ visibility: "public" }), true);
assert.equal(canViewAtVisibility({ visibility: "friends", isFriend: true }), true);
assert.equal(canViewAtVisibility({ visibility: "friends", isFriend: false }), false);
assert.equal(canViewAtVisibility({ visibility: "private", isFriend: true }), false);
assert.equal(canViewAtVisibility({ visibility: "private", isSelf: true }), true);
assert.equal(normalizeProfileVisibility("self"), "private");
assert.equal(resolveProfileVisibility({
  mainSettings: { privacy: { profileVisibility: "friends" } },
  legacyPrivacy: { profileVisibility: "public" },
}), "friends");

const profileVerseService = fs.readFileSync(
  path.join(backendRoot, "roraArch/services/profileVerseLibraryService.js"),
  "utf8",
);
assert.match(profileVerseService, /import \{ canViewUserProfile \} from "\.\.\/contracts\/profileVisibility\.js"/);
assert.match(profileVerseService, /const profileAccess = await canViewUserProfile\(numericViewerId, ownerId\)/);
assert.match(profileVerseService, /if \(!profileAccess\.allowed\) return null/);

const friendsCornerService = fs.readFileSync(
  path.join(backendRoot, "roraArch/services/friendsCornerService.js"),
  "utf8",
);
assert.match(friendsCornerService, /getEffectiveProfileVisibilityMany/);
assert.match(friendsCornerService, /profileVisibleFriendIds/);

const friendActivityService = fs.readFileSync(
  path.join(backendRoot, "roraArch/services/friendActivityService.js"),
  "utf8",
);
assert.match(friendActivityService, /canViewAtVisibility\(\{ visibility: profileVisibility, isFriend \}\)/);
assert.match(friendActivityService, /canViewAtVisibility\(\{ visibility: profileVisibility, isFriend: true \}\)/);

const overlaySource = fs.readFileSync(
  path.join(repoRoot, "rora-frontend/src/main/profileLibrary/ProfileVerseLibrary.jsx"),
  "utf8",
);
assert.match(overlaySource, /Follow Verse visibility/);
assert.match(overlaySource, /Follow profile visibility/);
assert.match(overlaySource, /Rora friends only/);
assert.match(overlaySource, /overall \{profileGate\} profile is the first gate/);
assert.doesNotMatch(overlaySource, /title: "Everyone"/);
assert.doesNotMatch(overlaySource, /title: "Match Verse access"/);

console.log("Profile and Verse-post layered privacy contract: ok");
