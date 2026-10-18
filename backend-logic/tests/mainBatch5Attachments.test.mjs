// MAIN-B5 C5-11.6 (owner decision 2026-10-18): five attachments per message.
// The exact chosen order is part of the operation fingerprint for Main and
// Look Into sends, so a retry is the same five files in the same order and a
// reordered set is a different request. Fixture keys only; nothing is sent.
import { beforeEach, expect, test, vi } from 'vitest';
import { randomUUID } from 'node:crypto';

vi.mock('../shared/db.js', () => ({ supabase: {} }));
const { requestOperation } = await import('../roraArch/reliability/operationIdentity.js');
const { createLookIntoOperation } = await import('../roraArch/reliability/lookIntoOperationIdentity.js');
const { MESSAGE_ATTACHMENT_MAX_FILES, messageStagedAttachmentsSchema } = await import('../roraArch/schemas/messageAttachmentSchema.js');
const { resetKeyringCache } = await import('../shared/protectedData.js');

const source = (n) => ({ name: `clip ${n}.mp4`, type: 'video/mp4', size: 50000000, sha256: String(n).repeat(64).slice(0, 64) });
const five = (order) => order.map((slot) => ({ slot, source: source(slot) }));

beforeEach(() => {
  vi.stubEnv('RORA_VERIFIER_KEY_ACTIVE', 'b5test');
  vi.stubEnv('RORA_VERIFIER_KEY_B5TEST', Buffer.alloc(32, 7).toString('base64'));
  resetKeyringCache();
});

test('the limit is 5 files in slots 0-4; 6 files or slot 5 are refused', () => {
  expect(MESSAGE_ATTACHMENT_MAX_FILES).toBe(5);
  expect(messageStagedAttachmentsSchema.safeParse(five([0, 1, 2, 3, 4])).success).toBe(true);
  expect(messageStagedAttachmentsSchema.safeParse([...five([0, 1, 2, 3, 4]), { slot: 5, source: source(5) }]).success).toBe(false);
  expect(messageStagedAttachmentsSchema.safeParse([{ slot: 5, source: source(5) }]).success).toBe(false);
});

test('Main send-staged: the same five in the same order fingerprint identically; a reorder does not', async () => {
  const key = randomUUID();
  const req = (order) => ({ get: (name) => (name === 'Idempotency-Key' ? key : undefined), headers: {}, params: {},
    body: { threadId: '12001', text: '', stagedAttachments: five(order) } });
  const a = await requestOperation(req([3, 0, 4, 1, 2]), 70001, 'main_message');
  const b = await requestOperation(req([3, 0, 4, 1, 2]), 70001, 'main_message');
  const c = await requestOperation(req([0, 1, 2, 3, 4]), 70001, 'main_message');
  expect(a.requestHash).toBe(b.requestHash);
  expect(c.requestHash).not.toBe(a.requestHash);
});

test('Look Into: five files bind in their chosen order; six are refused', () => {
  const thread = randomUUID();
  const target = { userId: 70001, verseKey: 'aesthetic_club', verseId: 90001, subaccountId: 80001, threadId: thread };
  const body = (order) => ({ verseKey: 'aesthetic_club', verseId: 90001, threadId: thread, text: 'x', stagedAttachments: five(order) });
  const operationId = randomUUID();
  const a = createLookIntoOperation({ userId: 70001, operationId, target, body: body([4, 2, 0, 3, 1]) });
  const b = createLookIntoOperation({ userId: 70001, operationId, target, body: body([4, 2, 0, 3, 1]) });
  const c = createLookIntoOperation({ userId: 70001, operationId, target, body: body([0, 1, 2, 3, 4]) });
  expect(a.requestHash).toBe(b.requestHash);
  expect(c.requestHash).not.toBe(a.requestHash);
  expect(() => createLookIntoOperation({ userId: 70001, operationId, target,
    body: { ...body([0, 1, 2, 3, 4]), stagedAttachments: [...five([0, 1, 2, 3, 4]), { slot: 5, source: source(5) }] } }))
    .toThrow(expect.objectContaining({ code: 'invalid_staged_message' }));
});
