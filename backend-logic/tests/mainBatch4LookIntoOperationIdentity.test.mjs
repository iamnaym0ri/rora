import { test, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { createLookIntoOperation, checkLookIntoOperationReceipt, stagedLookIntoMessageBodySchema, LOOK_INTO_OPERATION_RETENTION_MS } from '../roraArch/reliability/lookIntoOperationIdentity.js';

const id = 'abcdef00-0000-4000-8000-000000000001', thread = 'abcdef00-0000-4000-8000-000000000002';
const user = 70001, result = 'abcdef00-0000-4000-8000-000000000003';
const env = { RORA_VERIFIER_KEY_ACTIVE: 'b4old', RORA_VERIFIER_KEY_B4OLD: Buffer.alloc(32, 121).toString('base64') };
const nextEnv = { ...env, RORA_VERIFIER_KEY_ACTIVE: 'b4next', RORA_VERIFIER_KEY_B4NEXT: Buffer.alloc(32, 122).toString('base64') };
const now = Date.parse('2026-10-16T00:00:00Z');
const target = () => ({ userId: user, verseKey: 'aesthetic_club', verseId: 90001, subaccountId: 80001, threadId: thread });
const source = () => ({ name: 'original café clip.mp4', type: 'video/mp4', size: 64, sha256: 'a'.repeat(64) });
const body = () => ({ verseKey: 'aesthetic_club', verseId: 90001, threadId: thread, text: 'private original draft',
  stagedAttachments: [{ slot: 0, source: source() }, { slot: 2, source: { ...source(), name: 'second.mp4' } }] });
const make = (changes = {}, keyEnv = env) => createLookIntoOperation({ userId: user, operationId: id, target: target(), body: body(), ...changes }, { env: keyEnv });
const receipt = (operation = make()) => ({ user_id: user, operation_id: id, verse_key: operation.target.verseKey,
  verse_id: operation.target.verseId, thread_id: operation.target.threadId, sender_subaccount_id: operation.target.subaccountId,
  request_hash: operation.requestHash, result_id: result, created_at: new Date(now - 1000).toISOString() });
const check = (operation = make(), row = receipt(), options = {}) => checkLookIntoOperationReceipt(operation, row, { now, env, ...options });

test('native fingerprint is stable and keyed, hides draft/filenames from serialization and preserves ordered source identity', () => {
  const op = make(), same = make({ body: JSON.parse(JSON.stringify(body())) });
  expect(same.requestHash).toBe(op.requestHash);
  expect(op.requestHash).toMatch(/^vfy.v1.client-operation.b4old\./);
  expect(op.requestHash).not.toContain(createHash('sha256').update(op.secret).digest('hex'));
  expect(JSON.stringify(op)).not.toMatch(/private original draft|original café|secret|context/);
  expect(Object.isFrozen(op)).toBe(true); expect(Object.isFrozen(op.target)).toBe(true);
  expect(check(op)).toEqual({ state: 'committed', resultId: result, createdAt: new Date(now - 1000).toISOString() });
});

test('JSON object order and canonical UUID/Verse representations do not change the operation', () => {
  const value = body();
  const reordered = Object.fromEntries(Object.entries(value).reverse());
  reordered.verseId = '90001'; reordered.threadId = thread.toUpperCase();
  expect(make({ operationId: id.toUpperCase(), body: reordered }).requestHash).toBe(make().requestHash);
});

test('the parsed send snapshot is immutable and detached from later draft changes', () => {
  const draft = body(), op = make({ body: draft });
  draft.text = 'new draft'; draft.stagedAttachments[0].source.name = 'new filename.mp4';
  expect(op.body.text).toBe('private original draft'); expect(op.body.stagedAttachments[0].source.name).toBe(source().name);
  expect(() => { op.body.stagedAttachments.reverse(); }).toThrow();
  expect(() => { op.body.stagedAttachments[0].source.size++; }).toThrow();
  expect(check(op).state).toBe('committed');
});

test.each([
  ['text', value => { value.text += ' changed'; }], ['space', value => { value.text += ' '; }],
  ['filename', value => { value.stagedAttachments[0].source.name = 'renamed.mp4'; }],
  ['digest', value => { value.stagedAttachments[0].source.sha256 = 'b'.repeat(64); }],
  ['size', value => { value.stagedAttachments[0].source.size++; }],
  ['MIME', value => { value.stagedAttachments[0].source.type = 'video/webm'; }],
  ['order', value => { value.stagedAttachments.reverse(); }],
  ['slot', value => { value.stagedAttachments[0].slot = 1; }],
  ['reply', value => { value.replyToMessageId = result; }],
  ['GIF', value => { value.gif = { provider: 'giphy', providerId: 'fixture', url: 'https://example.test/gif' }; }],
])('a retry changing %s conflicts with the immutable original receipt', (_label, mutate) => {
  const changed = body(); mutate(changed);
  expect(() => check(make({ body: changed }))).toThrowError(expect.objectContaining({ code: 'idempotency_conflict', status: 409 }));
});

test('changing native persona or exact Verse/thread conflicts even for the same owner and template', () => {
  for (const altered of [{ ...target(), subaccountId: 80002 }, { ...target(), verseId: 90002 }, { ...target(), threadId: result }]) {
    const value = { ...body(), verseId: altered.verseId, threadId: altered.threadId };
    expect(() => check(make({ target: altered, body: value }))).toThrowError(expect.objectContaining({ code: 'idempotency_conflict' }));
  }
});

test.each([{ operationId: null }, { operationId: 'bad' }, { userId: 0 }, { userId: '70001' }, { userId: Number.MAX_SAFE_INTEGER + 1 }])('invalid operation identity cannot acquire a fingerprint: %j', changes => {
  expect(() => make(changes)).toThrowError(expect.objectContaining({ code: 'invalid_operation_identity' }));
});

test.each([{ subaccountId: 0 }, { userId: 70002 }, { verseId: 90002 }, { threadId: result }, { verseKey: 'anime' }, { verseId: null }])('a caller cannot substitute an inconsistent resolved target: %j', changes => {
  expect(() => make({ target: { ...target(), ...changes } })).toThrowError(expect.objectContaining({ code: 'invalid_operation_target' }));
});

test.each([
  { stagedAttachments: [] }, { stagedAttachments: Array.from({ length: 6 }, (_, slot) => ({ slot, source: source() })) },
  { stagedAttachments: [{ slot: 5, source: source() }] },
  { stagedAttachments: [{ slot: 0, source: source() }, { slot: 0, source: source() }] },
  { stagedAttachments: [{ slot: 0, source: { ...source(), size: 50000001 } }] },
  { stagedAttachments: [{ slot: 0, source: { ...source(), url: 'https://example.test/object' } }] },
  { attachments: [{ url: 'https://example.test/object' }] }, { threadId: 1 }, { replyToMessageId: 'not-a-native-uuid' },
])('strict staged body rejects ambiguous, oversized or unbound source data: %j', changes => {
  expect(stagedLookIntoMessageBodySchema.safeParse({ ...body(), ...changes }).success).toBe(false);
  expect(() => make({ body: { ...body(), ...changes } })).toThrowError(expect.objectContaining({ code: 'invalid_staged_message' }));
});

test('missing self Verse identity is refused; predefined identity retains its actual Verse binding', () => {
  const value = body(); delete value.verseId;
  expect(() => make({ body: value })).toThrowError(expect.objectContaining({ code: 'invalid_operation_target' }));
  value.verseKey = 'anime';
  const op = make({ body: value, target: { ...target(), verseKey: 'anime', verseId: null } });
  expect(check(op, receipt(op)).state).toBe('committed');
});

test('old verifier key confirms an unchanged request after active-key rotation; missing old key does not become absence', () => {
  const row = receipt(), op = make({}, nextEnv);
  expect(op.requestHash).not.toBe(row.request_hash);
  expect(check(op, row, { env: nextEnv }).state).toBe('committed');
  const retired = { ...nextEnv }; delete retired.RORA_VERIFIER_KEY_B4OLD;
  expect(() => check(op, row, { env: retired })).toThrow();
});

test('other account/operation receipt is never projected as the current result', () => {
  for (const changes of [{ user_id: user + 1 }, { operation_id: result }]) {
    expect(() => check(make(), { ...receipt(), ...changes })).toThrowError(expect.objectContaining({ code: 'operation_target_unavailable' }));
  }
});

test.each([{ request_hash: 'bad' }, { result_id: 'wrong' }, { created_at: 'bad' }, { created_at: new Date(now + 1).toISOString() }])('corrupt receipt is unavailable, never an absent or uncommitted operation: %j', changes => {
  expect(() => check(make(), { ...receipt(), ...changes })).toThrowError(expect.objectContaining({ code: 'operation_receipt_unavailable' }));
});

test('retention boundary refuses expired replay; missing result content does not erase a committed identity', () => {
  const row = { ...receipt(), created_at: new Date(now - LOOK_INTO_OPERATION_RETENTION_MS + 1).toISOString() };
  expect(check(make(), row).state).toBe('committed');
  row.created_at = new Date(now - LOOK_INTO_OPERATION_RETENTION_MS).toISOString();
  expect(() => check(make(), row)).toThrowError(expect.objectContaining({ code: 'operation_expired', status: 410 }));
  expect(check(make(), null)).toBe(null); // absence is evidence only, not send authorization
});
