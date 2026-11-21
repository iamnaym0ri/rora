// REFINEMENT List 01 S1: a provider GIF that Rora still re-hosts (Channel Hub, H1; a staged Look Into send that also
// carries uploads; a forward of an older re-hosted GIF) records its clearance under the EXACT matcher set the L1
// clearance used. Production's matcher shape: Arachnid Shield plus PhotoDNA, named with its generation
// ("photodna@<hex>"). Before S1 the recorder got "v1:arachnid_shield,photodna", missed the clearance and every such
// GIF answered 503 media_upload_transient (prod 21 Nov 19:31-19:33Z, provider_clearance_unavailable).
// List 01 S4 moved Main and Look Into picker GIFs to GIPHY references (no staging), so this covers the shared
// staging (stageMediaUpload, what those paths call) and the hub's proof (providerGifMatchers). The database is a
// fake keeping migration 16's clearances and enforcing migration 31's recorder lookup.
import { beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import sharp from "sharp";

const h = vi.hoisted(() => ({ bytes: null, clearances: [], stages: new Map(), recorder: [] }));
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../shared/supabaseAdmin.js", () => {
  const objects = new Map();
  const rpc = async (name, a) => {
    switch (name) {
      case "known_content_evidence_store_ready_v1": return { data: true, error: null };
      case "known_content_prior_matches_v1": return { data: [], error: null };
      case "known_content_prior_match_v1": return { data: false, error: null };
      case "record_known_content_clearances_v1":
        for (const d of a.p_sha256s) h.clearances.push({ owner: a.p_owner, sha256: d, matchers: a.p_matchers });
        return { data: null, error: null };
      case "known_content_clearances_v1":
        return { data: a.p_sha256s.filter((d) => h.clearances.some((c) => c.owner === a.p_owner && c.sha256 === d && c.matchers === a.p_matchers)), error: null };
      case "reserve_media_upload_v1": {
        const stage = h.stages.get(a.p_request_key) || { id: crypto.randomUUID(), object_id: crypto.randomUUID(), object_key: a.p_key, status: "reserved", sha256: a.p_sha256, owner: a.p_owner };
        h.stages.set(a.p_request_key, stage);
        return { data: { ...stage }, error: null };
      }
      case "finish_media_upload_v1": {
        for (const s of h.stages.values()) if (s.id === a.p_id) s.status = "stored";
        return { data: null, error: null };
      }
      case "record_provider_gif_clearance_v1": {
        h.recorder.push(a);
        const stage = [...h.stages.values()].find((s) => s.id === a.p_stage);
        if (!stage || stage.owner !== a.p_owner || stage.sha256 !== a.p_sha256 || stage.status !== "stored") return { data: null, error: { code: "P0001", message: "provider_gif_stage_unavailable" } };
        const cleared = h.clearances.some((c) => c.owner === a.p_owner && c.sha256 === a.p_source_sha256 && c.matchers === a.p_matchers);
        return cleared ? { data: true, error: null } : { data: null, error: { code: "P0001", message: "provider_gif_l1_unavailable" } };
      }
      default: return { data: null, error: { code: "PGRST202" } };
    }
  };
  const storage = {
    getBucket: async () => ({ data: { public: false }, error: null }),
    from: () => ({
      upload: async (key, buffer) => { objects.set(key, Buffer.from(buffer)); return { error: null }; },
      download: async (key) => ({ data: objects.has(key) ? new Blob([objects.get(key)]) : null, error: objects.has(key) ? null : { message: "missing" } }),
    }),
  };
  return { supabaseAdmin: { rpc, storage } };
});

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";
const { createKnownContentStage, __setKnownContentStageForTests } = await import("../mediaArch/knownContent/admissionStage.js");
const { supabaseAdmin } = await import("../shared/supabaseAdmin.js");
const { fetchVerifiedProviderGif } = await import("../shared/externalMediaImport.js");
const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
const { providerGifMatchers } = await import("../mediaArch/knownContent/providerGifClearance.js");

const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "fixture@example.invalid" };
const GENERATION = "0123456789abcdef";
const EXPECTED = `v1:arachnid_shield,photodna@${GENERATION}`;
const matcher = (id, generation = null) => ({ id, enabled: true, calls: 0,
  ...(generation ? { mediaClasses: new Set(["image", "animated_image"]), status: () => ({ state: "ready" }), generation: () => generation } : {}),
  async match() { this.calls += 1; return { status: "no_match", provider: id }; } });
// Production's shape (health 21 Nov: arachnid_shield + photodna, ready).
function productionStage() {
  return createKnownContentStage({ env: ENV, db: supabaseAdmin, reporter: {}, handleMatch: vi.fn(), log: { info() {}, warn() {}, error() {} },
    registry: { enabled: [matcher("arachnid_shield"), matcher("photodna", GENERATION)], describe: () => [] },
    matchFence: { has: () => false, add() {}, refresh: async () => true } });
}
const descriptor = { provider: "giphy", providerId: "fixture225", url: "https://media.giphy.com/media/fixture225/giphy.gif" };
const fetched = () => fetchVerifiedProviderGif(descriptor, { resolveGif: async () => ({ id: descriptor.providerId, url: descriptor.url }),
  fetchAsset: async () => new Response(h.bytes, { status: 200 }) });
const stage = async () => stageMediaUpload({ file: await fetched(), bucket: "rora-media", folder: "verse-dm/aesthetic_club/9/t-1/500/28/staged-v1/op", ownerId: 28, requestKey: "gif" });

beforeEach(async () => {
  h.bytes = await sharp({ create: { width: 3, height: 3, channels: 3, background: "#4477aa" } }).gif().toBuffer();
  h.clearances = []; h.stages = new Map(); h.recorder = [];
  __setKnownContentStageForTests(null);
});

describe("List 01 S1: a re-hosted provider GIF records its clearance with PhotoDNA enabled", () => {
  it("stages: the recorder gets the generation-qualified matcher set and finds the clearance", async () => {
    __setKnownContentStageForTests(productionStage());
    await expect(stage()).resolves.toMatchObject({ mime: "image/gif" });
    expect(h.clearances.map((c) => c.matchers)).toContain(EXPECTED);
    expect(h.recorder).toHaveLength(1);
    expect(h.recorder[0]).toMatchObject({ p_owner: 28, p_provider: "giphy", p_provider_id: "fixture225", p_source_sha256: sha(h.bytes), p_matchers: EXPECTED });
  });

  it("the hub's proof names the same set (providerGifMatchers prefers the stage's exact matchers)", async () => {
    const known = await productionStage().admit({ bytes: h.bytes, mime: "image/gif", mediaClass: "image", uploaderUserId: 28 });
    expect(known.matchers).toBe(EXPECTED);
    expect(providerGifMatchers(known)).toBe(EXPECTED);
    expect(() => providerGifMatchers({ ...known, matchers: "v1:bad matcher" })).toThrow(expect.objectContaining({ code: "media_upload_transient" }));
  });

  it("regression (the 4689ed29 shape): ids without the generation miss the clearance and the stage is refused", async () => {
    const real = productionStage();
    __setKnownContentStageForTests({ ...real, admit: async (args) => { const { matchers: _dropped, ...known } = await real.admit(args); return known; } });
    await expect(stage()).rejects.toMatchObject({ code: "media_upload_transient" });
    expect(h.recorder[0].p_matchers).toBe("v1:arachnid_shield,photodna");
  });
});
