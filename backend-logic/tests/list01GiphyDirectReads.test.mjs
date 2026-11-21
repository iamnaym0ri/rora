// REFINEMENT List 01 S4 (M1 + L1): what readers get for a GIPHY-direct picker GIF, and that it is never edited.
//   - the reference contract (GIPHY CDN only, provider id, dimensions);
//   - Main: meta.providerGif joins `attachments` after the moderation projection, never on a removed message, and a
//     planted or malformed value (a client-supplied meta before this change) never reaches a client;
//   - Look Into / Verse DMs: dm_messages.provider_gif joins `attachments` without inheriting the row's storage key;
//   - a GIF-only message answers the existing "not editable" refusal on Main and in the Verse.
// Installed builds: the item is {type:'gif', url:<GIPHY CDN>}, which release/2.2.14 and main's messageNormalize.js
// (toMainMessage/messageMedia) pass through to isGifAttachment → <ProtectedImage>, a plain <img> for a non-API URL.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ message: null, dmExisting: null, mutations: [], dmMutations: [] }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../roraArch/models/messagingModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getThreadForUser: async (_userId, threadId) => ({ thread: { id: threadId, kind: "dm", participants: [{ userId: 28 }, { userId: 30 }] }, messages: [] }),
  findMessageForParticipant: async () => h.message,
  mutateOwnedMessage: async (args) => { h.mutations.push(args); return { outcome: "accepted", result: { id: args.messageId, body: "edited", meta: {} } }; },
}));
vi.mock("../verseArch/shared/verseContentSubstrate.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSubAccountUserForRequest: async () => ({ id: 500, user_id: 28 }),
}));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  isSubAccMemberOfThread: async () => true,
  getDmMessageForMutation: async () => h.dmExisting,
  mutateOwnedDmMessage: async (args) => { h.dmMutations.push(args); return { outcome: "accepted", result: { id: args.messageId, content: "edited" } }; },
}));

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";
const contract = await import("../roraArch/contracts/providerGifReference.js");
const messaging = await import("../roraArch/services/messagingService.js");
const lookInto = await import("../roraArch/services/lookIntoService.js");
const verse = await import("../verseArch/verseService.js");

const REF = { provider: "giphy", providerId: "fixture225", url: "https://media2.giphy.com/media/fixture225/giphy.gif",
  previewUrl: "https://media2.giphy.com/media/fixture225/200w_d.gif", width: 480, height: 270 };
const GIF = { type: "gif", name: "GIF", ...REF };
const res = () => { const out = { statusCode: 200, body: undefined }; out.status = (c) => { out.statusCode = c; return out; }; out.json = (b) => { out.body = b; return out; }; out.set = () => out; return out; };

beforeEach(() => { h.message = null; h.dmExisting = null; h.mutations = []; h.dmMutations = []; });

describe("the reference contract", () => {
  it("keeps GIPHY's CDN only", () => {
    expect(contract.providerGifReference(REF)).toEqual(REF);
    expect(contract.providerGifReference({ ...REF, url: "https://i.giphy.com/media/fixture225/giphy.gif" })?.url).toBe("https://i.giphy.com/media/fixture225/giphy.gif");
    for (const url of ["https://evil.example/x.gif", "http://media.giphy.com/x.gif", "https://giphy.com/gifs/x", "https://media.giphy.com.evil.example/x.gif",
      "https://user:pw@media.giphy.com/x.gif", "https://media.giphy.com:8443/x.gif", "https://media.giphy.com/x.gif#f", "javascript:alert(1)"]) {
      expect(contract.providerGifReference({ ...REF, url })).toBeNull();
    }
    expect(contract.providerGifReference({ ...REF, provider: "tenor" })).toBeNull();
    expect(contract.providerGifReference({ ...REF, providerId: "../x" })).toBeNull();
    expect(contract.providerGifReference({ ...REF, previewUrl: "https://evil.example/p.gif" }).previewUrl).toBeNull();
    expect(contract.providerGifReference({ ...REF, width: -1, height: "9e9" })).toMatchObject({ width: null, height: null });
    expect(contract.PICKER_GIF_RATINGS).toEqual(new Set(["y", "g", "pg"]));
  });
});

describe("Main (M1): meta.providerGif", () => {
  const row = (meta, extra = {}) => ({ id: 9001, threadId: 2, senderId: 28, body: "[attachment]", meta, attachments: [], ...extra });
  it("joins attachments; the field itself never reaches a client", () => {
    const out = messaging.projectMainMessageForResponse(row({ providerGif: REF }));
    expect(out.attachments).toEqual([GIF]);
    expect(out.meta).not.toHaveProperty("providerGif");
  });
  it("after uploads, on a mixed message", () => {
    const upload = { type: "image/png", url: "https://cdn.example/x.png", name: "x.png" };
    expect(messaging.projectMainMessageForResponse(row({ providerGif: REF }, { attachments: [upload] })).attachments.at(-1)).toEqual(GIF);
  });
  it("not on a removed message", () => {
    const out = messaging.projectMainMessageForResponse(row({ providerGif: REF }, { _moderation: { viewerVisibility: "removed_notice" } }));
    expect(out.attachments).toEqual([]);
  });
  it("a planted or malformed value is dropped, never shown", () => {
    for (const planted of [{ ...REF, url: "https://evil.example/grabber.gif" }, "https://media.giphy.com/x.gif", { provider: "giphy" }]) {
      const out = messaging.projectMainMessageForResponse(row({ providerGif: planted }));
      expect(out.attachments).toEqual([]);
      expect(JSON.stringify(out)).not.toContain("evil.example");
    }
  });
  it("a GIF-only message is not editable (409 message_not_editable), and nothing is mutated", async () => {
    h.message = row({ providerGif: REF });
    const r = res();
    await messaging.editMessage({ user: { id: 28 }, params: { messageId: "9001" }, body: { threadId: 2, body: "new" } }, r);
    expect([r.statusCode, r.body.code]).toEqual([409, "message_not_editable"]);
    expect(h.mutations).toEqual([]);
    h.message = row({});
    const ok = res();
    await messaging.editMessage({ user: { id: 28 }, params: { messageId: "9001" }, body: { threadId: 2, body: "new" } }, ok);
    expect(h.mutations).toHaveLength(1);
  });
});

describe("Look Into (L1): dm_messages.provider_gif", () => {
  const dm = (extra = {}) => ({ id: "m-1", thread_id: "t-1", sender_subaccount_id: 500, content: null, attachments: null,
    media_url: null, created_at: "2026-11-21T00:00:00Z", visible_at: "2026-11-21T00:00:00Z", provider_gif: REF, ...extra });
  it("joins attachments", () => {
    expect(lookInto.projectLookIntoMessageForResponse(dm()).attachments).toEqual([GIF]);
  });
  it("never inherits the row's storage key on a mixed message", () => {
    const upload = { type: "image", url: "/media/owned/obj-1", name: "x.png" };
    const out = lookInto.projectLookIntoMessageForResponse(dm({ attachments: [upload], media_url: "/media/owned/obj-1",
      media_storage_provider: "supabase", media_storage_bucket: "rora-media", media_storage_object_key: "verse-dm/k/t/obj-1.png" }));
    expect(out.attachments.at(-1)).toEqual(GIF);
  });
  it("an invalid stored value is dropped", () => {
    expect(lookInto.projectLookIntoMessageForResponse(dm({ provider_gif: { ...REF, url: "https://evil.example/x.gif" } })).attachments).toEqual([]);
    expect(lookInto.projectLookIntoMessageForResponse(dm({ provider_gif: null })).attachments).toEqual([]);
  });
  it("the Verse's own DM read shows it as an attachment; the column never reaches a client", () => {
    const out = verse.projectVerseMessageForResponse(dm({ attachments: [] }));
    expect(out.attachments).toEqual([GIF]);
    expect(out).not.toHaveProperty("provider_gif");
    expect(verse.projectVerseMessageForResponse(dm({ provider_gif: null }))).not.toHaveProperty("provider_gif");
  });
  it("a GIF-only Verse DM is not editable (409 MESSAGE_EDIT_TEXT_ONLY), and nothing is mutated", async () => {
    h.dmExisting = dm();
    const r = res();
    await verse.editDmMessage({ user: { id: 28 }, params: { messageId: "00000000-0000-4000-8000-000000000001" },
      body: { verseType: "aesthetic_club", verseId: 9, threadId: "t-1", content: "new" } }, r);
    expect([r.statusCode, r.body.code]).toEqual([409, "MESSAGE_EDIT_TEXT_ONLY"]);
    expect(h.dmMutations).toEqual([]);
  });
});
