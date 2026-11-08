// Local reproduction (no network): stage two images the way the composer does, then resolve them the way
// createAestheticPost does, against a fake stage table. Prints the outcome of each path.
import { createHash, randomUUID } from 'node:crypto';
const root = '/home/iamnaym0ri/projects/rora-main-b4/backend-logic/';
process.env.SUPABASE_URL ||= 'http://127.0.0.1:9'; process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'x';
const m = await import(root + 'shared/composerStagedMedia.js');
const { composerVerseType } = await import(root + 'verseArch/media/composerStageAuthority.js');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const rows = [];
const db = {
  rpc: async (name) => ({ data: name === 'account_is_hidden' ? false : null, error: null }),
  from: () => { const f = { cond: {} }; const q = {
    select: () => q, eq: (c, v) => { f.cond[c] = v; return q; },
    in: (c, vs) => { const data = rows.filter((r) => String(r.owner_user_id) === String(f.cond.owner_user_id) && vs.includes(r[c])); return Promise.resolve({ data, error: null }); } }; return q; },
};
const userId = 30, operationId = randomUUID();
const png = Buffer.from('89504e470d0a1a0a', 'hex');
const items = [];
for (const slot of [0, 1]) {
  const bytes = Buffer.concat([png, Buffer.from(`fixture-${slot}`)]);
  const source = { name: `img${slot}.png`, type: 'image/png', size: bytes.length, sha256: sha(bytes) };
  const upload = async ({ folder, ownerId, requestKey, intendedUse }) => {
    const target = m.composerStageBinding({ kind: 'verse_post', userId, scope: { verseType: 'aesthetics' }, operationId, slot });
    rows.push({ id: randomUUID(), request_key: target.key, object_id: randomUUID(), bucket: 'rora-media', object_key: `${folder}/${randomUUID()}.png`,
      owner_user_id: ownerId, authority: 'owned', intended_audience: 'owner', intended_use: intendedUse({ mediaClass: 'image' }), sha256: source.sha256,
      size_bytes: bytes.length, mime_type: 'image/png', status: 'stored', expires_at: new Date(Date.now() + 86400000).toISOString() });
    return { mediaClass: 'image' };
  };
  try {
    const r = await m.stageComposerMedia({ kind: 'verse_post', userId, scope: { verseType: composerVerseType('aesthetics') }, operationId, slot, source: JSON.stringify(source), file: { buffer: bytes, mimetype: 'image/png' } }, { db, upload, prescreen: async () => {} });
    console.log('stage', slot, r.state);
  } catch (e) { console.log('stage', slot, 'ERR', e.code, e.status, e.message); }
  items.push({ slot, source, alt: '', isCover: slot === 0 });
}
for (const verseType of ['aesthetics', 'aesthetic']) {
  try {
    const parsed = m.parseComposerStagedMedia('verse_post', JSON.parse(JSON.stringify({ operationId, items })));
    const out = await m.resolveComposerMedia({ kind: 'verse_post', userId, scope: { verseType: composerVerseType(verseType) }, stagedMedia: parsed }, { db });
    console.log('create resolve', verseType, 'OK', out.length);
  } catch (e) { console.log('create resolve', verseType, 'ERR', e.code, e.status ?? '', e.reason ?? '', e.message); }
}
console.log('BUCKET const check: rows bucket rora-user-uploads');
