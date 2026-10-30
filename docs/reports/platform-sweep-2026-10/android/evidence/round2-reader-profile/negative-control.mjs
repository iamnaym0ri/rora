import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const base = 'd24e9f24b674ffed18142fb675702687006752c2';
const source = execFileSync('git', ['show', `${base}:rora-frontend/src/blocks/features/reader/useReaderRuntime.js`], { encoding: 'utf8' });
const start = source.indexOf('  const saveOpenProfile = useCallback(async () => {');
const end = source.indexOf('  }, [profileOverlay, showToast, verseId]);', start);
assert(start >= 0 && end > start);
const body = source.slice(start + '  const saveOpenProfile = useCallback(async () => {'.length, end);
let overlay = { editing: true, busy: false, draft: { displayName: 'Fixture', bio: 'zqxv-canary-hold', links: [] }, profile: { subaccountId: '9997', bio: 'Original', savedWorks: [] } };
let runtime = { viewer: overlay.profile, identity: { curator: { subaccountId: '9996' } } };
const toasts = [];
const save = new Function('profileOverlay', 'setProfileOverlay', 'axios', 'verseId', 'setRuntime', 'showToast', 'errorMessage', 'managedReaderAvatar', `return async () => {${body}};`)(
  overlay, next => { overlay = next(overlay); }, { patch: async () => ({ status: 202, data: { ok: true, held: true, code: 'content_held' } }) }, '9999',
  next => { runtime = next(runtime); }, message => toasts.push(message), (_e, fallback) => fallback, value => value,
);
await save();
assert.equal(overlay.draft, null); assert.equal(overlay.editing, false); assert.equal(runtime.viewer, undefined); assert.deepEqual(toasts, ['Profile saved']);
process.stdout.write(JSON.stringify({ base, sourceSha256: createHash('sha256').update(source).digest('hex'), reproduced: '202 held acknowledgement discarded draft, replaced viewer with undefined and reported Profile saved', proof: 'isolated exact original callback; no network' }) + '\n');
