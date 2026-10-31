// CS-1 (PS-SAFE-API-906): the Discord connector card never shows an external image Rora hasn't scanned.
// Only Discord's avatar hash is stored; the card's avatar is an imported Rora image (released by media safety)
// whose recorded hash is the current one, or nothing.
import { beforeEach, describe, expect, test, vi } from "vitest";

const db = { rows: new Map(), writes: [] };
function chain(table) {
  const q = { filters: {}, op: "select", payload: null };
  const api = {
    select() { return api; },
    eq(col, val) { q.filters[col] = val; return api; },
    update(payload) { q.op = "update"; q.payload = payload; return api; },
    upsert(payload) { q.op = "upsert"; q.payload = payload; db.writes.push({ table, op: "upsert", payload }); db.rows.set("discord", { id: 77, status: "linked", ...payload }); return Promise.resolve({ data: null, error: null }); },
    maybeSingle() { const row = db.rows.get("discord") || null; return Promise.resolve({ data: row, error: null }); },
    then(resolve) {
      if (q.op === "update") { db.writes.push({ table, op: "update", payload: q.payload }); const row = db.rows.get("discord"); db.rows.set("discord", { ...row, ...q.payload }); }
      return Promise.resolve({ data: null, error: null }).then(resolve);
    },
  };
  return api;
}
vi.mock("../shared/db.js", () => ({ supabase: { from: (table) => chain(table) } }));

const { buildDiscordConnectorSnapshot } = await import("../roraArch/contracts/oauthContracts.js");
const { discordIdentity, buildConnectorCardView, linkDiscordConnector, refreshDiscordConnectorOnSignIn } = await import("../roraArch/contracts/connectorContract.js");

const HASH = "0123456789abcdef0123456789abcdef";
const PROFILE = { id: "289476152938475610", username: "ada", global_name: "Ada", avatar: HASH };
const MEDIA = { url: "/media/owned/11111111-1111-4111-8111-111111111111", sha256: "a".repeat(64), avatarHash: HASH };
beforeEach(() => { db.rows.clear(); db.writes.length = 0; });

describe("the connector identity keeps a hash, never a URL", () => {
  test("snapshot and identity carry the validated hash only", () => {
    const snap = buildDiscordConnectorSnapshot(PROFILE);
    expect(snap.avatarHash).toBe(HASH);
    expect(JSON.stringify(snap)).not.toContain("cdn.discordapp.com");
    for (const bad of ["../x", "https://evil.example/a.png", "A".repeat(32), "123", null]) expect(buildDiscordConnectorSnapshot({ ...PROFILE, avatar: bad }).avatarHash).toBeNull();
    const id = discordIdentity(snap);
    expect(id).toEqual({ externalId: PROFILE.id, username: "ada", displayName: "Ada", avatarHash: HASH, accountCreatedAt: snap.accountCreatedAt });
  });

  test("an imported image is kept only for the same Discord account's same avatar", () => {
    const snap = buildDiscordConnectorSnapshot(PROFILE);
    const prior = { externalId: PROFILE.id, avatarHash: HASH, avatarMedia: MEDIA };
    expect(discordIdentity(snap, prior).avatarMedia).toEqual(MEDIA);
    expect(discordIdentity({ ...snap, avatarHash: "f".repeat(32) }, prior).avatarMedia).toBeUndefined();
    expect(discordIdentity({ ...snap, externalId: "1" }, prior).avatarMedia).toBeUndefined();
    expect(discordIdentity({ ...snap, avatarHash: null }, prior).avatarMedia).toBeUndefined();
  });
});

describe("the card shows only an imported Rora image with the current hash", () => {
  const row = (identity) => ({ connector_key: "discord", connector_type: "social", metadata: { identity } });
  test("a legacy hotlinked URL is never served", () => {
    expect(buildConnectorCardView(row({ externalId: "1", avatar: `https://cdn.discordapp.com/avatars/1/${HASH}.png`, avatarHash: HASH })).identity.avatar).toBeNull();
  });
  test("an imported image with the current hash is served; a stale or foreign URL is not", () => {
    expect(buildConnectorCardView(row({ avatarHash: HASH, avatarMedia: MEDIA })).identity.avatar).toBe(MEDIA.url);
    expect(buildConnectorCardView(row({ avatarHash: "f".repeat(32), avatarMedia: MEDIA })).identity.avatar).toBeNull();
    expect(buildConnectorCardView(row({ avatarHash: HASH, avatarMedia: { ...MEDIA, url: `https://cdn.discordapp.com/avatars/1/${HASH}.png` } })).identity.avatar).toBeNull();
    expect(buildConnectorCardView(row({ avatarHash: HASH, avatarMedia: { ...MEDIA, url: "https://evil.example/x.png" } })).identity.avatar).toBeNull();
    expect(buildConnectorCardView(row({ avatarHash: HASH, avatarMedia: { ...MEDIA, url: "/media/owned/../../x" } })).identity.avatar).toBeNull();
  });
});

describe("both writers store no URL", () => {
  test("linkDiscordConnector and the sign-in refresh write the hash and keep a matching imported image", async () => {
    const snap = { ...buildDiscordConnectorSnapshot(PROFILE), connectionsFetched: true };
    await linkDiscordConnector(42, snap);
    const linked = db.writes.find((w) => w.op === "upsert").payload.metadata.identity;
    expect(linked.avatarHash).toBe(HASH);
    expect(JSON.stringify(db.writes)).not.toContain("cdn.discordapp.com");
    // A release installed the imported image; a sign-in refresh with the same avatar keeps it.
    const stored = db.rows.get("discord");
    db.rows.set("discord", { ...stored, metadata: { ...stored.metadata, identity: { ...stored.metadata.identity, avatarMedia: MEDIA } } });
    await refreshDiscordConnectorOnSignIn(42, snap);
    const refreshed = db.writes.filter((w) => w.op === "update").at(-1).payload.metadata.identity;
    expect(refreshed.avatarMedia).toEqual(MEDIA);
    expect(refreshed.avatar).toBeUndefined();
    // A changed avatar drops it.
    await refreshDiscordConnectorOnSignIn(42, { ...snap, avatarHash: "f".repeat(32) });
    expect(db.writes.filter((w) => w.op === "update").at(-1).payload.metadata.identity.avatarMedia).toBeUndefined();
    expect(JSON.stringify(db.writes)).not.toContain("cdn.discordapp.com");
  });
});
