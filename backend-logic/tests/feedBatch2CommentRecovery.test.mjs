import { beforeEach, expect, test, vi } from 'vitest';
const h = vi.hoisted(() => ({ row: null, post: null, denied: false, visible: true, reads: [], persona: null }));
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {} } }));
// PS-SAFE-API-011: the operation service also asks whether an operation without a receipt was held. Never held here.
vi.mock('../moderationArch/textSafety/heldTextService.js', () => ({ heldOperationStatus: async () => null, cancelHeldOperation: async () => null, supersedeHeldOperation: async () => {} }));
vi.mock('../roraArch/reliability/operationIdentity.js', () => ({
  OPERATION_TABLES: { main_comment: 'rora_comments' }, CANCELLABLE_OPERATION_KINDS: new Set(['main_message']),
  readOperationResult: async target => { h.reads.push(target); return target.userId === 8 ? h.row : null; },
  operationTombstoned: async () => false,
  cancelOperation: vi.fn(),
  operationError: error => error.status ? { status: error.status, body: { code: error.code } } : null,
}));
vi.mock('../roraArch/reliability/reliableCommentAccess.js', () => ({ reliableCommentAccess: async () => {
  if (h.denied) throw Object.assign(new Error('access lost'), { status: 403, code: 'operation_target_unavailable' });
} }));
vi.mock('../roraArch/services/verseCommentProjection.js', () => ({ projectVerseComments: async ({ rows }) => rows.map(row => ({
  id: row.id, postId: row.post_id, text: row.text, parentCommentId: row.parent_comment_id,
  createdAt: row.created_at, subaccountId: 18, userId: row.user_id,
  username: 'verse-only', pfp: h.persona?.avatar?.src || null, author: h.persona,
})) }));
vi.mock('../roraArch/services/mainPostAccess.js', () => ({ accessiblePostReference: async () => h.post }));
vi.mock('../pushArch/pushEligibility.js', () => ({ subjectVisible: async () => h.visible }));
vi.mock('../roraArch/models/messagingModel.js', () => ({}));
vi.mock('../roraArch/models/blockModel.js', () => ({ isBlocked: async () => false }));
vi.mock('../roraArch/services/messagingService.js', () => ({ ownerMainMessageView: vi.fn() }));
import { getOperationResult, cancelOperationRequest } from '../roraArch/reliability/operationService.js';
import { cancelOperation } from '../roraArch/reliability/operationIdentity.js';
import { acknowledgedComment, mergeComments } from '../../rora-frontend/src/main/feed/commentModel.js';

beforeEach(() => {
  h.row = { id: 90, post_id: 100, user_id: 8, verse_subaccount_id: 18, text: 'Reply', parent_comment_id: null, created_at: '2026-10-14T00:00:00Z' };
  h.post = { id: 100, verse_type: 'self_verse', verse_id: '41' };
  h.denied = false; h.visible = true; h.reads = [];
  h.persona = { subaccountId: '18', displayName: 'Verse persona', avatar: { src: '/verses/41/resources/example/renditions/avatar.sq' } };
  vi.clearAllMocks();
});
const request = (userId = 8) => ({ params: { kind: 'main_comment', operationId: '12345678-1234-4234-8234-123456789abc' }, session: { user: { id: userId, username: 'PRIVATE_MAIN_NAME', pfp: 'PRIVATE_MAIN_AVATAR' } } });
const response = () => ({ statusCode: 200, status(value) { this.statusCode = value; return this; }, set() {}, json(value) { this.body = value; return this; } });

test.each(['reader', 'showcase_wall', 'channel_hub'])('%s first/native/recovered rows converge on one canonical comment without a Main persona', async recipe => {
  const res = response(); await getOperationResult(request(), res);
  expect(res.statusCode).toBe(200);
  expect(JSON.stringify(res.body)).not.toContain('PRIVATE_MAIN');
  expect(res.body.result.interaction).toMatchObject({ postId: 100, id: 90, user: { username: 'verse-only' } });
  const resource = { native: recipe !== 'channel_hub', workId: '100' };
  const fields = { text: 'Reply' };
  const recovered = acknowledgedComment(res.body.result, resource, fields, true);
  const native = { id: '90', text: 'Reply', parentId: null, createdAt: h.row.created_at, author: h.persona };
  const initial = acknowledgedComment({ comment: native }, resource, fields);
  const refreshed = mergeComments([initial], [recovered], [native]);
  expect(refreshed).toHaveLength(1);
  expect(refreshed[0]).toMatchObject({ id: '90', author: h.persona });
  if (resource.native) expect(recovered.author).toBeNull(); // typed refresh remains authoritative
});
test('recovered reply retains parent identity and rejects wrong work or changed original payload', async () => {
  h.row.parent_comment_id = 81;
  const res = response(); await getOperationResult(request(), res);
  const data = res.body.result;
  expect(acknowledgedComment(data, { native: true, workId: '100' }, { text: 'Reply', parentId: 81 }, true).parentId).toBe(81);
  expect(() => acknowledgedComment(data, { native: true, workId: '101' }, { text: 'Reply', parentId: 81 }, true)).toThrow();
  expect(() => acknowledgedComment(data, { native: true, workId: '100' }, { text: 'Changed', parentId: 81 }, true)).toThrow();
});
test('another account cannot recover the receipt', async () => {
  const res = response(); await getOperationResult(request(9), res);
  expect(res.statusCode).toBe(404); expect(res.body.code).toBe('operation_not_found');
});
test.each(['membership', 'deleted-work', 'hidden-comment'])('%s loss cannot return a visible committed row or authorize a resend', async reason => {
  if (reason === 'membership') h.denied = true;
  if (reason === 'deleted-work') h.post = null;
  if (reason === 'hidden-comment') h.visible = false;
  const res = response(); await getOperationResult(request(), res);
  expect(res.statusCode).toBe(reason === 'membership' ? 403 : 410);
  expect(res.body.result).toBeUndefined();
});
test('comment cancellation remains unsupported; local abort cannot claim server cancellation', async () => {
  const res = response(); await cancelOperationRequest(request(), res);
  expect(res.statusCode).toBe(400); expect(res.body.code).toBe('operation_cancel_unsupported');
  expect(cancelOperation).not.toHaveBeenCalled();
});
