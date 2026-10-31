/**
 * PS-FUNC-IOS-717 (server half): the read-only upload status for a Showcase
 * Work image, by the client's upload id. The real Resource service (intake,
 * discard and the new status read) over in-memory tables; storage, admission
 * and the upload registry are doubles. Synthetic ids only.
 *
 * Run: npx vitest run tests/showcaseUploadStatus.test.mjs
 */
import crypto from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/upload-status.env";
  process.env.SUPABASE_URL = "https://storage.upload-status.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "upload-status-tests-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "upload-status-fixture";
  return { memory: null };
});
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
vi.mock("../shared/db.js", () => ({
  supabase: { from: (...args) => mocks.memory.client.from(...args), rpc: (...args) => mocks.memory.client.rpc(...args) },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));

const service = await import("../verseArch/resources/verseResourceService.js");
const { uploadRegistryKey } = await import("../shared/stagedMediaUpload.js");
const { default: showcaseRoutes } = await import("../verseArch/recipes/showcaseRoutes.js");

const VERSE = 61, OWNER = 7, OTHER = 9;
const AUTH = service.SHOWCASE_WORK_IMAGE_AUTHORITY;
const ctx = (userId = OWNER) => ({ verseId: VERSE, userId });
const file = () => ({ buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), mimetype: "image/png", size: 7, originalname: "w.png" });
let stages;

beforeEach(() => {
  stages = new Map();
  mocks.memory = createMemoryTables({
    verses: [{ verse_id: VERSE, slug: "harbour-wall", template_key: "gallery_showcase", is_predefined: false, owner_user_id: OWNER, visibility: "public", status: "active", compiled_payload: {}, governance: null }],
    verse_memberships: [
      { id: 1, verse_id: VERSE, user_id: OWNER, role: "owner", subaccount_id: 9701, status: "active" },
      { id: 2, verse_id: VERSE, user_id: OTHER, role: "member", subaccount_id: 9703, status: "active" },
    ],
    verse_resources: [], verse_resource_links: [], verse_owner_audit_events: [],
  }, { rpc: { lifecycle_hidden_subjects: () => [] } });
  Object.assign(service.__deps, {
    resolveRecipeInstance: async () => ({ id: "fixture-instance" }),
    recordAudit: async () => ({ ok: true }),
    observeContentChange: () => {},
    deleteResourceObject: async () => ({ ok: true, disposition: "removed" }),
    uploadResourceObject: async ({ folder }) => ({ storage_bucket: "rora-resource-private", storage_object_key: `${folder}/u.png`,
      storage_public_url: null, storage_access_mode: "private", mime_type: "image/png", size_bytes: 7, original_filename: "w.png" }),
    admitResourceMedia: async () => ({ view: null }),
    readUploadStage: async ({ requestKey }) => stages.get(requestKey) ?? null,
  });
});

const status = (key, userId = OWNER) => service.readProfileImageIntake(ctx(userId), { idempotencyKey: key, authority: AUTH });
const stageKey = (key, userId = OWNER) => uploadRegistryKey({ ownerId: userId, authority: "resource", folder: `verse/${VERSE}/resources/showcase`, requestKey: key });

const { cleanupStagedMediaUploads } = await import("../shared/stagedMediaUpload.js");
test("717: failed removal leaves bytes and cleanup stage, but status asserts absent",async()=>{
  const key="reviewer-cleanup-0001";
  const stage={id:1,bucket:"fixture-private",object_key:"fixture.png",status:"stored",expires_at:"2000-01-01T00:00:00Z"};
  stages.set(stageKey(key),stage);
  const objects=new Set([stage.object_key]);let finishCalled=false;
  const db={rpc:async(name)=>{
    if(name==="claim_expired_media_uploads_v1"){
      // Claim SQL sets cleanup and a retry lease before the storage removal.
      stage.status="cleanup";stage.expires_at="2999-01-01T00:00:00Z";return {data:[stage],error:null};
    }
    if(name==="complete_expired_media_upload_v1"){finishCalled=true;stage.status="cleaned";return {error:null};}
    throw Error("unexpected RPC");
  }};
  const result=await cleanupStagedMediaUploads({db,remove:async()=>({ok:false,disposition:"retry_required"})});
  expect(result).toEqual({claimed:1,completed:0});expect(finishCalled).toBe(false);
  expect(objects.has(stage.object_key)).toBe(true);expect(stage.status).toBe("cleanup");
  expect(await status(key)).toEqual({ok:true,state:"absent"}); // BUG: contract says server holds nothing.
});
test("717: discarded retry_required receipt omits resource needed by documented retry",async()=>{
  const key="reviewer-discard-0001";
  const staged=await service.createProfileImageResource(ctx(),{slot:"main",file:file(),idempotencyKey:key,authority:AUTH});
  expect(staged.ok).toBe(true);service.__deps.deleteResourceObject=async()=>({ok:false,disposition:"retry_required"});
  const discarded=await service.discardProfileImageResource(ctx(),staged.descriptor.resourceId,undefined,{authority:AUTH});
  expect(discarded.ok).toBe(true);const receipt=await status(key);
  expect(receipt).toMatchObject({ok:true,state:"discarded",cleanupStatus:"retry_required"});
  expect(receipt.resourceId).toBeUndefined();expect(receipt.media).toBeUndefined();
});
