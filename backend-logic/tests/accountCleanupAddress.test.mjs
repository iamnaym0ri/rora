// The account cleanup worker opens the subject's sealed address for the
// staff-record erasure review and never narrows the review when it cannot.
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { generateKeyMaterial, resetKeyringCache } from '../shared/protectedData.js';

const state = vi.hoisted(() => ({ row: null, steps: [], rpc: [] }));
vi.mock('../roraArch/models/accountDeletionModel.js', () => ({ recordStep: async (...args) => state.steps.push(args) }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
vi.mock('../mediaArch/cdnPurge.js', () => ({ PURGE_OUTCOME: { ACCEPTED: 'accepted' }, purgeMediaReferences: async () => ({ outcome: 'accepted' }) }));
vi.mock('../shared/db.js', () => ({ supabase: {
  rpc: async (name, args) => { state.rpc.push([name, args]); return { error: name === 'assert_admin_erasure_ready_v1' ? { code: 'P0001' } : null, data: null }; },
  from: (table) => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: table === 'rora' ? state.row : { inventory_complete: true, copy_actions_complete: true, next_review_at: new Date(Date.now() + 86400000).toISOString() }, error: null }) }; return q; },
} }));

let service; let fields;
beforeAll(async () => {
  process.env.RORA_DATA_KEY_ACTIVE = 'k1'; process.env.RORA_DATA_KEY_K1 = generateKeyMaterial();
  process.env.RORA_INDEX_KEY_ACTIVE = 'k1'; process.env.RORA_INDEX_KEY_K1 = generateKeyMaterial();
  process.env.RORA_PROTECTED_FIELDS = 'sealed'; resetKeyringCache();
  fields = await import('../roraArch/contracts/protectedFields.js');
  service = await import('../roraArch/services/accountCleanupService.js');
});
beforeEach(() => { state.steps = []; state.rpc = []; });

test('a sealed address is opened and passed to the erasure review; an erased account passes none', async () => {
  state.row = { id: 7, email: null, ...fields.emailColumns({ id: 7, email: 'subject@example.invalid', mode: 'sealed' }) };
  expect(await service.openCleanupSubjectAddress(7)).toBe('subject@example.invalid');
  await expect(service.runCleanupPrerequisites({ id: 99, cleanup_user_id: 7, claim_token: 't' })).rejects.toMatchObject({ code: 'admin_records_review_required' });
  expect(state.rpc.find(([name]) => name === 'assert_admin_erasure_ready_v1')[1]).toEqual({ p_request: 99, p_token: 't', p_subject_email: 'subject@example.invalid' });
  state.row = null;
  expect(await service.openCleanupSubjectAddress(7)).toBe(null);
});

test('an address that cannot be opened stops the run and records why; the review is never called without it', async () => {
  const other = fields.emailColumns({ id: 8, email: 'other@example.invalid', mode: 'sealed' });
  state.row = { id: 7, email: null, email_enc: other.email_enc, email_bidx: other.email_bidx };
  await expect(service.runCleanupPrerequisites({ id: 99, cleanup_user_id: 7, claim_token: 't' })).rejects.toMatchObject({ code: 'subject_address_unavailable' });
  expect(state.steps).toEqual([[99, 't', 'retained_copies', 'subject_address_unavailable']]);
  expect(state.rpc.map(([name]) => name)).not.toContain('assert_admin_erasure_ready_v1');
});
