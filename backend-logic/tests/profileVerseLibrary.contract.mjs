import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PROFILE_VERSE_CONTENT_MODEL,
  canSurfaceProfileVerse,
  defaultProfileVerseAudience,
  profileVerseAudiencesForRelation,
} from "../roraArch/contracts/profileVerseLibrary.js";
import {
  buildProfileVerseTimeline,
  VERSE_POST_FOUR_WEEKS_MS,
  VERSE_POST_WEEK_MS,
  versePostTimeline,
} from "../../rora-frontend/src/main/profileLibrary/profileVerseTimeline.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

assert.equal(PROFILE_VERSE_CONTENT_MODEL, "profile_verse_library_v1");
assert.equal(profileVerseAudiencesForRelation("self"), null);
assert.deepEqual(profileVerseAudiencesForRelation("friend"), ["public", "friends"]);
assert.deepEqual(profileVerseAudiencesForRelation("outsider"), ["public"]);
assert.equal(canSurfaceProfileVerse("friends", "friend"), true);
assert.equal(canSurfaceProfileVerse("friends", "outsider"), false);
assert.equal(canSurfaceProfileVerse("self", "self"), true);
assert.equal(canSurfaceProfileVerse("self", "friend"), false);
assert.equal(defaultProfileVerseAudience("public"), "public");
assert.equal(defaultProfileVerseAudience("invite_only"), "friends");
assert.equal(defaultProfileVerseAudience("private"), "self");

const serviceSource = fs.readFileSync(path.join(root, "roraArch/services/profileVerseLibraryService.js"), "utf8");
assert.match(serviceSource, /\.eq\("owner_user_id", ownerId\)/);
assert.match(serviceSource, /\.eq\("status", "active"\)/);
assert.match(serviceSource, /\.eq\("is_predefined", false\)/);
assert.match(serviceSource, /get_profile_verse_engagement_counts/);
assert.match(serviceSource, /profile_verse_publications!inner/);
assert.match(serviceSource, /updatePublication/);
assert.match(serviceSource, /profile_verse_publications!inner\(audience, follows_verse_visibility, status, created_at\)/);
assert.match(serviceSource, /builder_config, is_predefined, created_at/);
assert.match(serviceSource, /createdAt: row\.created_at \|\| null/);
assert.match(serviceSource, /publishedAt: publication\?\.created_at \|\| null/);
assert.doesNotMatch(serviceSource, /\.from\("verse_likes"\)/);

const birthMigrationSource = fs.readFileSync(path.join(root, "scripts/sql/2026-08-25_verses_creation_timestamp.sql"), "utf8");
assert.match(birthMigrationSource, /add column if not exists created_at timestamptz/);
assert.match(birthMigrationSource, /vm\.user_id = v\.owner_user_id/);
assert.match(birthMigrationSource, /alter column created_at set not null/);

const migrationSource = fs.readFileSync(path.join(root, "scripts/sql/2026-08-24_profile_verse_engagement.sql"), "utf8");
for (const table of ["profile_verse_likes", "profile_verse_comments", "profile_verse_shares"]) {
  assert.match(migrationSource, new RegExp(`create table if not exists public\\.${table}`));
  assert.match(migrationSource, new RegExp(`alter table public\\.${table} enable row level security`));
}
assert.match(migrationSource, /references public\.verses\(verse_id\) on delete cascade/);
assert.match(migrationSource, /revoke all on function public\.get_profile_verse_engagement_counts/);

const publicationMigrationSource = fs.readFileSync(path.join(root, "scripts/sql/2026-08-24_profile_verse_publications.sql"), "utf8");
assert.match(publicationMigrationSource, /create table if not exists public\.profile_verse_publications/);
assert.match(publicationMigrationSource, /Profile publication audience cannot exceed Verse access/);
assert.match(publicationMigrationSource, /create trigger profile_verse_publication_sync/);
assert.match(publicationMigrationSource, /status in \('published', 'archived', 'removed'\)/);
assert.match(publicationMigrationSource, /grant select, update on table public\.profile_verse_publications to authenticated/);

const profileSource = fs.readFileSync(path.resolve(root, "../rora-frontend/src/main/sections/ProfileSection.jsx"), "utf8");
const librarySource = fs.readFileSync(path.resolve(root, "../rora-frontend/src/main/profileLibrary/ProfileVerseLibrary.jsx"), "utf8");
const timelineSource = fs.readFileSync(path.resolve(root, "../rora-frontend/src/main/profileLibrary/profileVerseTimeline.js"), "utf8");
assert.match(profileSource, /’s Verse library/);
assert.match(profileSource, /const isPostsMode = false/);
assert.match(librarySource, /buildVersePreviewPath\(verse\.slug\)/);
assert.match(librarySource, /profile\/verses\/\$\{verse\.verseId\}\/comments/);
assert.match(librarySource, /contentType: "verse"/);
assert.match(librarySource, /resolveRenderer/);
assert.match(librarySource, /Verse post settings/);
assert.match(librarySource, /Remove from Main/);
assert.match(librarySource, /buildProfileVerseTimeline/);
assert.match(librarySource, /main-profile-verse-date-cluster/);
assert.match(librarySource, /timeline\.inlineLabel/);
assert.match(timelineSource, /elapsedMs < VERSE_POST_FOUR_WEEKS_MS/);

const now = new Date(2026, 7, 25, 12, 0, 0).getTime();
assert.equal(versePostTimeline(now - 22 * 60 * 60 * 1000, now).inlineLabel, "22h");
assert.equal(versePostTimeline(now - VERSE_POST_WEEK_MS, now).inlineLabel, "1 week ago");
assert.equal(versePostTimeline(now - 3 * VERSE_POST_WEEK_MS, now).inlineLabel, "3 weeks ago");
const fourWeeksOld = versePostTimeline(now - VERSE_POST_FOUR_WEEKS_MS, now);
assert.equal(fourWeeksOld.inlineLabel, "");
assert.match(fourWeeksOld.clusterKey, /^date:/);
assert.match(fourWeeksOld.clusterLabel, /2026/);

const sameDayMorning = new Date(2026, 5, 1, 9, 0, 0).toISOString();
const sameDayEvening = new Date(2026, 5, 1, 20, 0, 0).toISOString();
const priorDay = new Date(2026, 4, 31, 20, 0, 0).toISOString();
const grouped = buildProfileVerseTimeline([
  { verseId: 1, createdAt: sameDayMorning },
  { verseId: 3, createdAt: priorDay },
  { verseId: 2, createdAt: sameDayEvening },
], now);
assert.deepEqual(grouped.map((row) => row.verse.verseId), [2, 1, 3]);
assert.deepEqual(grouped.map((row) => row.showCluster), [true, false, true]);

const shellSource = fs.readFileSync(path.resolve(root, "../rora-frontend/src/main/MainShell.jsx"), "utf8");
assert.doesNotMatch(shellSource, /MainComposerOverlay/);
assert.doesNotMatch(shellSource, /<span>Post<\/span>/);

console.log("Profile Verse library contract — publication privacy, lifecycle isolation, engagement, native saves, and composer retirement passed");
