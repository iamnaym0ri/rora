// REFINEMENT List 03 part 4 (item 8): Verse 328's media answered 404. Its banner (browseAnimationUrl) is a Resource
// that moderation removed (bytes kept, so the gateway refuses it); the Verses section's membership payloads
// (GET /overview/poll) still handed it out, so the iPhone requested it on every render. The cards already drop such
// pictures; the payloads now do too: a dead picture is null and the carousel falls back to the Verse's own hero.
// Real: mediaArch/verseListingVisuals.js (deadVisualUrls, withoutDeadMembershipVisuals). Faked: the database rows.
import { expect, it, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { warn() {}, error() {}, info() {} } }));
process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rorasocial.com";
process.env.RORA_MEDIA_REFERENCE_SECRET = "list03-dead-membership-secret-0123456789abcdef";
const ref = await import("../mediaArch/mediaReference.js");
ref.resetMediaReferenceKeys();
const { withoutDeadMembershipVisuals } = await import("../mediaArch/verseListingVisuals.js");

const key = (n) => `verse/328/resources/cccccccc-0000-4000-8000-00000000000${n}.webp`;
const url = (k) => ref.mediaUrlForObject({ bucket: "rora-media", objectKey: k });
const rows = [
  { id: "r1", storage_bucket: "rora-media", storage_object_key: key(1), status: "active", moderation_status: "clean", deleted_at: null },     // hero
  { id: "r2", storage_bucket: "rora-media", storage_object_key: key(2), status: "active", moderation_status: "clean", deleted_at: null },     // background
  { id: "r3", storage_bucket: "rora-media", storage_object_key: key(3), status: "active", moderation_status: "removed", deleted_at: null },   // banner
];
const db = (fail = false) => ({ from(table) {
  const filters = [];
  const q = { select() { return q; }, in(c, v) { filters.push((r) => v.includes(r[c])); return q; },
    then(resolve) { if (fail) return Promise.resolve({ data: null, error: { code: "57014" } }).then(resolve);
      const data = table === "verse_resources" ? rows.filter((r) => filters.every((f) => f(r))) : [];
      return Promise.resolve({ data, error: null }).then(resolve); } };
  return q; } });
const payload = (over = {}) => ({ available: true, verseId: 328, isPredefined: false, identity: {
  heroImageUrl: url(key(1)), backgroundImageUrl: url(key(2)), browseAnimationUrl: url(key(3)), panelHeroUrl: url(key(1)),
  carouselBackground: { kind: "banner", src: url(key(3)) }, accentColor: "#fff", ...over } });

it("the removed banner is null and the carousel shows the Verse's own hero; the clean pictures stay", async () => {
  const [p] = await withoutDeadMembershipVisuals([payload()], { supabase: db() });
  console.log("L03 Verse 328 identity:", JSON.stringify({ banner: p.identity.browseAnimationUrl, carousel: p.identity.carouselBackground.kind }));
  expect(p.identity.browseAnimationUrl).toBeNull();
  expect(p.identity.carouselBackground).toEqual({ kind: "hero", src: url(key(1)) });
  expect(p.identity.heroImageUrl).toBe(url(key(1)));
  expect(p.identity.backgroundImageUrl).toBe(url(key(2)));
  expect(p.identity.accentColor).toBe("#fff");
});

it("with no live hero either, the carousel is black (as for a Verse with no pictures)", async () => {
  const [p] = await withoutDeadMembershipVisuals([payload({ heroImageUrl: url(key(3)), panelHeroUrl: url(key(3)) })], { supabase: db() });
  expect(p.identity.heroImageUrl).toBeNull();
  expect(p.identity.panelHeroUrl).toBeNull();
  expect(p.identity.carouselBackground).toEqual({ kind: "black", src: null });
});

it("untouched: all-clean payloads, predefined Verses, unavailable payloads, and a failed state read (fails open, as the cards)", async () => {
  const clean = payload({ browseAnimationUrl: url(key(2)), carouselBackground: { kind: "banner", src: url(key(2)) } });
  const list = [clean];
  expect(await withoutDeadMembershipVisuals(list, { supabase: db() })).toBe(list);
  const predefined = { ...payload(), isPredefined: true };
  expect((await withoutDeadMembershipVisuals([predefined], { supabase: db() }))[0]).toBe(predefined);
  const unavailable = { available: false, verseId: 328 };
  expect((await withoutDeadMembershipVisuals([unavailable], { supabase: db() }))[0]).toBe(unavailable);
  const original = payload();
  expect((await withoutDeadMembershipVisuals([original], { supabase: db(true) }))[0]).toBe(original);
});
