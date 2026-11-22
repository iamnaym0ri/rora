// REFINEMENT List 03 part 2 (owner's call: option B): a Showcase work image the device may keep.
//
// The member route `/verses/:verseId/showcase/works/:workId/image` answered `private, no-store`, so the Joined feed
// fetched the same work images on every remount (live, 22 Nov: 1,041 requests and 90.6 MB a day for 56 images,
// never a 304). Its URL now names the work's current cover Resource: `?v=<coverResourceId>`. A Resource's object is
// written once at creation and never replaced, so that URL always means the same bytes; a new cover is a new Resource
// and therefore a new URL. The route keeps such an answer on the device (`private, max-age=86400, immutable`, the
// rule DM media follows) only when `v` is the current cover, the object's name is write-once and the object carries
// no restriction. Anything else (no `v`, a stale one, a restriction) is `private, no-store`, as before. Never a
// shared cache, and the gate (Verse, visibility, moderation) runs on every request that reaches the API.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const WORK_IMAGE_VERSION_PARAM = "v";

/** The version a member work-image URL carries: the cover Resource id, lower case, or null. */
export function workImageVersion(coverResourceId) {
  const id = String(coverResourceId ?? "").trim().toLowerCase();
  return UUID_RE.test(id) ? id : null;
}

/** The member gate path for a work's image, versioned by its cover when it has one. */
export function memberWorkImagePath(verseId, workId, coverResourceId) {
  const path = `/verses/${encodeURIComponent(String(verseId))}/showcase/works/${encodeURIComponent(String(workId))}/image`;
  const version = workImageVersion(coverResourceId);
  return version ? `${path}?${WORK_IMAGE_VERSION_PARAM}=${version}` : path;
}

/** A member work-image path, versioned or not (the readers that swap it for a message-bound cover match both). */
export const MEMBER_WORK_IMAGE_PATH_RE = /^\/verses\/\d+\/showcase\/works\/\d+\/image(?:\?v=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$/;
