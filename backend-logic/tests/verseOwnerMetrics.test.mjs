import { beforeEach, expect, test, vi } from 'vitest';
const h = vi.hoisted(() => ({ model: {
  fetchVerseById: vi.fn(), countActivePublicRooms: vi.fn(), countVerseRooms: vi.fn(), countVerseBoards: vi.fn(),
  countActiveMembers: vi.fn(), countActiveRooms: vi.fn(), countVersePosts: vi.fn(), sumVersePostLikes: vi.fn(),
  fetchVerseLastActivityAt: vi.fn(), readVersePostMetrics: vi.fn(),
} }));
vi.mock('../verseArch/verseModel.js', () => h.model);
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {}, debug() {} } }));
vi.mock('../verseArch/controlPlane/ownerAuditService.js', () => ({listOwnerAuditEvents: async()=>[]}));
vi.mock('../verseArch/controlPlane/supportPolicyStore.js', () => ({loadSupportPolicy: async()=>({})}));
vi.mock('../verseArch/services/verseAnalyticsService.js', () => ({getVerseAnalyticsSummary: async()=>null}));
vi.mock('../verseArch/services/verseModerationService.js', () => ({getModerationSummary: async()=>null}));
vi.mock('../verseArch/services/recipeInstanceService.js', () => ({getActiveRecipeInstanceForVerse: async()=>null}));
vi.mock('../verseArch/resources/verseResourceModel.js', () => ({getResourceStatusSummary: async()=>null}));
vi.mock('../verseArch/configCore/rolloutFlags.js', () => ({getRolloutFlags: ()=>({canonicalProviderEnabled:false})}));
import { buildOwnerControlOverview } from '../verseArch/controlPlane/controlOverviewService.js';
const read = userId => buildOwnerControlOverview({verseId:41,userId});
beforeEach(()=>{
  for(const fn of Object.values(h.model)) fn.mockReset().mockResolvedValue(0);
  h.model.fetchVerseById.mockResolvedValue({verse_id:41,owner_user_id:30,status:'active',visibility:'public',builder_config:{}});
  h.model.fetchVerseLastActivityAt.mockResolvedValue(null);
  h.model.readVersePostMetrics.mockResolvedValue({postCount:0,likeCount:0});
});
test('non-owner refused before any aggregate; no new authority', async()=>{
  await expect(read(28)).rejects.toMatchObject({status:403}); expect(h.model.readVersePostMetrics).not.toHaveBeenCalled();
});
test('one owner-scoped read, real zero remains available', async()=>{
  const result=await read(30);
  expect(h.model.readVersePostMetrics).toHaveBeenCalledExactlyOnceWith(41,{viewerId:30});
  expect(result.metrics.posts).toMatchObject({value:0,available:true,scope:'released_readable'});
  expect(result.metrics.totalPostLikes).toMatchObject({value:0,available:true});
  expect(result.metrics.members).toMatchObject({value:0,available:true});
  expect(result.capabilities.boards).toMatchObject({artifactCount:0,artifactCountAvailable:true});
});
test('content query failure leaves independent counts available and both content metrics unavailable', async()=>{
  h.model.readVersePostMetrics.mockRejectedValue(Error('unavailable'));
  h.model.countVersePosts.mockRejectedValue(Error('unavailable'));h.model.sumVersePostLikes.mockRejectedValue(Error('unavailable'));
  const result=await read(30);
  expect(result.metrics.posts).toMatchObject({value:null,available:false});
  expect(result.metrics.totalPostLikes).toMatchObject({value:null,available:false});
  expect(result.metrics.members).toMatchObject({value:0,available:true});
});
test.each([null,undefined,-1,true,'bad',1.5])('invalid auxiliary count %j is unavailable, not zero',async value=>{
  for(const name of ['countActiveMembers','countActiveRooms','countActivePublicRooms','countVerseRooms','countVerseBoards']) h.model[name].mockResolvedValue(value);
  const result=await read(30);
  expect(result.metrics.members).toMatchObject({value:null,available:false});
  expect(result.metrics.activeRooms).toMatchObject({value:null,available:false});
  expect(result.capabilities.boards).toMatchObject({artifactCount:null,artifactCountAvailable:false});
  expect(result.capabilities.chatRoom).toMatchObject({artifactCount:null,artifactCountAvailable:false});
  expect(result.instanceTelemetry.roomCount.available).toBe(false);
});
test('auxiliary read rejection also withholds count', async()=>{
  h.model.countActiveMembers.mockRejectedValue(Error('offline'));
  expect((await read(30)).metrics.members).toMatchObject({value:null,available:false});
});
