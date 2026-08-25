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
assert.match(serviceSource, /createdAt: publication\?\.created_at \|\| null/);
assert.doesNotMatch(serviceSource, /builder_config, is_predefined, created_at/);
assert.doesNotMatch(serviceSource, /\.from\("verse_likes"\)/);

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
assert.match(profileSource, /’s Verse library/);
assert.match(profileSource, /const isPostsMode = false/);
assert.match(librarySource, /buildVersePreviewPath\(verse\.slug\)/);
assert.match(librarySource, /profile\/verses\/\$\{verse\.verseId\}\/comments/);
assert.match(librarySource, /contentType: "verse"/);
assert.match(librarySource, /resolveRenderer/);
assert.match(librarySource, /Verse post settings/);
assert.match(librarySource, /Remove from Main/);
assert.match(librarySource, /function versePostTimeline/);
assert.match(librarySource, /main-profile-verse-date-cluster/);
assert.match(librarySource, /timeline\.inlineLabel/);

const shellSource = fs.readFileSync(path.resolve(root, "../rora-frontend/src/main/MainShell.jsx"), "utf8");
assert.doesNotMatch(shellSource, /MainComposerOverlay/);
assert.doesNotMatch(shellSource, /<span>Post<\/span>/);

console.log("Profile Verse library contract — publication privacy, lifecycle isolation, engagement, native saves, and composer retirement passed");
