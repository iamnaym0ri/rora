/**
 * Release 2.2.18a (owner: "could you do the import if I approved it"): the Discord picture imported through admission.
 *   - fetched only from Discord's CDN for a valid id and hash (no redirects, at most 2 MB, an image type);
 *   - staged as the person's own upload (users/<id>/connectors/discord: layer 1 runs there) and admitted as
 *     connector_avatar exactly like Main's profile picture (suitability.image, no person), its pending target the
 *     connector row's metadata.identity.avatarMedia { url, avatarHash, importedAt } (migration 54);
 *   - nothing is fetched again while the picture is current or an admission for the same hash is open;
 *   - any failure is reported, never thrown (the link or sign-in is never affected);
 *   - the card shows the imported picture (its gateway URL) only while its hash is the identity's current one.
 * REAL: discordAvatarImport.js, buildMediaAdmission / admissionObjectFromUpload, connectorContract.buildConnectorCardView.
 * Run: npx vitest run tests/release2218aDiscordAvatar.test.mjs
 */
import fs from "node:fs";
import { describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
vi.mock("../shared/db.js", () => ({ supabase: { from() { throw new Error("unexpected database IO"); }, rpc() { throw new Error("unexpected database IO"); } } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } } }));

const { discordAvatarUrl, importDiscordAvatar, connectorAvatarSubjectId } = await import("../roraArch/services/discordAvatarImport.js");
const { buildConnectorCardView } = await import("../roraArch/contracts/connectorContract.js");

const HASH = "0123456789abcdef0123456789abcdef";
const connector = (identity = {}) => ({ id: 71, user_id: 501, metadata: { identity: { externalId: "175928847299117063", avatarHash: HASH, ...identity } } });
function fakes({ type = "image/png", bytes = 1000, status = 200, uploadError = null, latest = null } = {}) {
  const calls = { fetch: [], upload: [], admit: [], dispatch: 0, pending: 0 };
  return {
    calls,
    deps: {
      db: {},
      fetchImpl: vi.fn(async (url, opts) => { calls.fetch.push({ url, opts }); return { ok: status === 200, status, headers: new Map([["content-type", type], ["content-length", String(bytes)]]), arrayBuffer: async () => new Uint8Array(bytes).buffer }; }),
      upload: vi.fn(async (args) => {
        calls.upload.push(args);
        if (uploadError) throw uploadError;
        return { publicUrl: "https://api.rorasocial.com/media/owned/00000000-0000-4000-8000-000000000071", bucket: "rora-media", mediaId: "00000000-0000-4000-8000-000000000071",
          objectKey: "users/501/connectors/discord/x.png", sha256: "c".repeat(64), mime: "image/png", bytes, mediaClass: "image" };
      }),
      admit: vi.fn(async (args) => { calls.admit.push(args); return { id: "adm", state: "checking" }; }),
      latest: vi.fn(async () => latest),
      ready: vi.fn(async () => "enforce"),
      dispatch: () => { calls.dispatch += 1; },
      notePending: () => { calls.pending += 1; },
      log: { warn() {}, info() {} },
    },
  };
}

describe("where the picture comes from", () => {
  test("only Discord's CDN, for an id and hash Discord would issue", () => {
    expect(discordAvatarUrl("175928847299117063", HASH)).toBe(`https://cdn.discordapp.com/avatars/175928847299117063/${HASH}.png?size=256`);
    expect(discordAvatarUrl("175928847299117063", `a_${HASH}`)).toMatch(/\/a_0123.*\.png\?size=256$/);
    for (const [id, hash] of [["../x", HASH], ["1", HASH], ["175928847299117063", "https://evil"], ["175928847299117063", HASH.slice(1)], [null, HASH]]) {
      expect(discordAvatarUrl(id, hash)).toBeNull();
    }
  });
});

describe("the import", () => {
  test("staged as the person's own upload, admitted like Main's profile picture, targeting the connector row", async () => {
    const { deps, calls } = fakes();
    expect(await importDiscordAvatar(connector(), deps)).toBe("admitted");
    expect(calls.fetch[0].url).toBe(`https://cdn.discordapp.com/avatars/175928847299117063/${HASH}.png?size=256`);
    expect(calls.fetch[0].opts.redirect).toBe("error");
    expect(calls.upload[0]).toMatchObject({ folder: "users/501/connectors/discord", ownerId: 501, file: { mimetype: "image/png", size: 1000 } });
    const admitted = calls.admit[0];
    expect(admitted).toMatchObject({ subjectType: "connector_avatar", subjectId: "71:avatarMedia", ownerUserId: 501 });
    expect(admitted.admission.requiredCapabilities).toEqual(["suitability.image"]);
    expect(admitted.admission.hold).toBeNull();
    expect(admitted.admission.objects[0]).toMatchObject({ bucket: "rora-media", objectKey: "users/501/connectors/discord/x.png", class: "image" });
    expect(admitted.pendingTarget).toMatchObject({ table: "user_connectors", key: { id: 71 }, path: ["identity", "avatarMedia"], value: { avatarHash: HASH } });
    // 2.2.19 (owner item 16): the upload's own reference, as stored for Main's profile picture (never canonicalised
    // into a storage URL, which in production is the internal gateway the database cannot bind).
    expect(admitted.pendingTarget.value.url).toBe("https://api.rorasocial.com/media/owned/00000000-0000-4000-8000-000000000071");
    expect(calls.dispatch).toBe(1);
    expect(connectorAvatarSubjectId(71)).toBe("71:avatarMedia");
  });

  test("nothing is fetched while the picture is current, or an admission for the same hash is open", async () => {
    const current = fakes();
    expect(await importDiscordAvatar(connector({ avatarMedia: { url: "/media/owned/00000000-0000-4000-8000-000000000071", avatarHash: HASH } }), current.deps)).toBe("current");
    const open = fakes({ latest: { state: "checking", pending_target: { value: { avatarHash: HASH } } } });
    expect(await importDiscordAvatar(connector(), open.deps)).toBe("pending");
    expect([...current.calls.fetch, ...open.calls.fetch]).toEqual([]);
    // A new hash (a changed Discord picture) is imported even with an old open admission.
    const changed = fakes({ latest: { state: "checking", pending_target: { value: { avatarHash: "f".repeat(32) } } } });
    expect(await importDiscordAvatar(connector(), changed.deps)).toBe("admitted");
  });

  test("no avatar, a non-image, too large, Discord unavailable, or a refused upload: reported, never thrown, nothing admitted", async () => {
    expect(await importDiscordAvatar(connector({ avatarHash: null }), fakes().deps)).toBe("no_avatar");
    for (const [opts, code] of [[{ type: "text/html" }, "failed:discord_avatar_not_an_image"], [{ bytes: 3 * 1024 * 1024 }, "failed:discord_avatar_too_large"],
      [{ status: 404 }, "failed:discord_avatar_unavailable"], [{ uploadError: Object.assign(new Error("refused"), { code: "media_refused" }) }, "failed:media_refused"]]) {
      const { deps, calls } = fakes(opts);
      expect(await importDiscordAvatar(connector(), deps)).toBe(code);
      expect(calls.admit).toEqual([]);
    }
  });
});

describe("the card", () => {
  const row = (avatarMedia) => ({ connector_key: "discord", connector_type: "social", metadata: { identity: { externalId: "1", avatarHash: HASH, avatarMedia } } });
  test("shows the imported picture while its hash is current; never a Discord URL", () => {
    expect(buildConnectorCardView(row({ url: "/media/owned/00000000-0000-4000-8000-000000000071", avatarHash: HASH })).identity.avatar)
      .toBe("/media/owned/00000000-0000-4000-8000-000000000071");
    expect(buildConnectorCardView(row({ url: "/media/owned/00000000-0000-4000-8000-000000000071", avatarHash: "f".repeat(32) })).identity.avatar).toBeNull();
    expect(buildConnectorCardView(row({ url: `https://cdn.discordapp.com/avatars/1/${HASH}.png`, avatarHash: HASH })).identity.avatar).toBeNull();
    expect(buildConnectorCardView(row(null)).identity.avatar).toBeNull();
  });
});

describe("wiring (source)", () => {
  test("a link, an import and a sign-in with a new avatar start the import; the release has a handler", () => {
    const auth = fs.readFileSync(new URL("../roraArch/services/authOnboardingService.js", import.meta.url), "utf8");
    expect(auth.match(/void importDiscordAvatarForUser\(/g)?.length).toBe(3);
    const drainer = fs.readFileSync(new URL("../roraArch/services/mediaReleaseDrainer.js", import.meta.url), "utf8");
    expect(drainer).toMatch(/\["connector_avatar", releaseConnectorAvatar\]/);
    const review = fs.readFileSync(new URL("../moderationArch/privilege/subjectMediaReviewService.js", import.meta.url), "utf8");
    expect(review).toMatch(/connector_avatar: SLOT_ID/);
    const migration = fs.readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-11-14_54_connector_avatar_admission.sql", import.meta.url), "utf8");
    for (const fn of ["media_safety_slot_target_check_v1", "media_safety_install_slot_v1", "media_safety_admission_write_guard_v1", "authorize_owned_media_v4"]) {
      expect(migration).toContain(`md5(pg_get_functiondef('public.${fn}'::regproc))`);
    }
  });
});
