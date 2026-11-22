// REFINEMENT List 03 part 2: a stored placeholder is not a persona's picture.
// Live (22 Nov): 20 active Verse seats store the retired Pinterest default and 2 store "/brand/default-avatar.png"
// as their picture; Ethereal's commenter (another account, not 28 or 30) is one of the two, so its Look Into showed
// the placeholder. The persona projections now answer null for a stored placeholder, which every client draws as its
// own default. No row is rewritten. Main profile pictures keep their documented default.
// Real: the helpers and the projections the reads use (no database).
import { expect, it } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rorasocial.com";
process.env.RORA_MEDIA_REFERENCE_SECRET = "list03-placeholder-secret-0123456789abcdef";
const ref = await import("../mediaArch/mediaReference.js");
ref.resetMediaReferenceKeys();
const { isPlaceholderPicture, personaPicture, resolveProfilePicture, DEFAULT_PROFILE_PICTURE_URL } = await import("../roraArch/contracts/profileDefaults.js");
const media = await import("../verseArch/channelHub/profile/profileMedia.js");
const { PROFILE_MEDIA_RENDITIONS } = media;

const RETIRED = "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";
const REAL = ref.mediaUrlForObject({ bucket: "rora-media", objectKey: "users/28/pfp/2abbdad4-35f1-4c80-9b5c-639d9f38f225.jpg" });
const AVATAR = PROFILE_MEDIA_RENDITIONS.AVATAR;

it("recognises the stored placeholders, and nothing else", () => {
  for (const v of ["/brand/default-avatar.png", " /brand/default-avatar.png ", "/brand/default-avatar.png?v=2", "https://app.rorasocial.com/brand/default-avatar.png",
    "https://rorasocial.com/brand/default-avatar.png", RETIRED]) expect(isPlaceholderPicture(v), v).toBe(true);
  for (const v of [REAL, "", null, undefined, "/brand/logo.png", "https://example.com/me.jpg", { resourceId: "x" }]) expect(isPlaceholderPicture(v)).toBe(false);
  expect(personaPicture("/brand/default-avatar.png")).toBeNull();
  expect(personaPicture(REAL)).toBe(REAL);
  expect(personaPicture(null)).toBeNull();
});

it("the Showcase discussion's author.avatar (toRosterMediaDescriptor) is null for a placeholder seat; a real one is kept", () => {
  // The Ethereal Look Into read (S1): author.avatar was { mediaRef, rendition, src: "/brand/default-avatar.png" }.
  expect(media.toRosterMediaDescriptor("/brand/default-avatar.png", { verseId: 318, rendition: AVATAR })).toBeNull();
  expect(media.toRosterMediaDescriptor(RETIRED, { verseId: 318, rendition: AVATAR })).toBeNull();
  const real = media.toRosterMediaDescriptor(REAL, { verseId: 330, rendition: AVATAR });
  expect(real?.src).toBe(REAL);
});

it("the profile document, the roster flag and the descriptor all read a placeholder as absent", () => {
  expect(media.toProfileMediaDescriptor("/brand/default-avatar.png", { rendition: AVATAR })).toEqual({ availability: "absent", descriptor: null });
  expect(media.projectStoredProfileMediaForCompatibility(RETIRED, { verseId: 318, rendition: AVATAR })).toBeNull();
  expect(media.hasMappableStoredProfileMedia("/brand/default-avatar.png", { rendition: AVATAR })).toBe(false);
  expect(media.hasMappableStoredProfileMedia(REAL, { rendition: AVATAR })).toBe(true);
});

it("Main profile pictures are unchanged: the documented default still resolves to the local default", () => {
  expect(resolveProfilePicture(null)).toBe(DEFAULT_PROFILE_PICTURE_URL);
  expect(resolveProfilePicture(RETIRED)).toBe(DEFAULT_PROFILE_PICTURE_URL);
});
