// Runs the real gate, and extracts the real worker's pure revision/hold functions
// with Python AST (no server/model downloads, provider calls or worker startup).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
process.env.DOTENV_CONFIG_PATH = '/nonexistent/recipe-publication.env';
process.env.SUPABASE_URL = 'https://recipe-publication.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-only';
const { screenForPublication, sourceRevisionFor } = await import('../moderationArch/moderation/publicationGate.js');
const { screenPostEdit } = await import('../moderationArch/moderation/publicationEditGate.js');
const { RECIPE_PUBLIC_TEXT_FIELDS } = await import('../moderationArch/moderation/recipePublicationText.js');
const policy = {
  getActivePolicy: async () => ({ is_active: true }),
  getAutoRemovePatterns: async () => ['^refused-fixture$'],
  getTextBlocklist: async () => ['held-fixture'],
  isClassifierEnabled: async (name) => name === 'textPatternMatching',
};
let assertions = 0;
for (const [namespace, fields] of Object.entries(RECIPE_PUBLIC_TEXT_FIELDS)) {
  for (const field of fields) {
    const metadata = { [namespace]: { [field]: 'refused-fixture' } };
    assert.equal((await screenForPublication({ text: 'benign', metadata, policy })).outcome, 'rejected');
    assert.equal((await screenPostEdit({ previous: { text: 'same', metadata: { [namespace]: { [field]: 'prior' } } },
      next: { text: 'same', metadata }, policy })).decision, 'refused');
    assertions += 2;
  }
}
for (const field of ['tags', 'moodTags', 'interestTags']) {
  assert.equal((await screenForPublication({ metadata: { discoveryLoop: { [field]: ['benign', 'zqxv-canary-hold'] } }, policy })).outcome, 'held');
  assertions++;
}
assert.equal((await screenForPublication({ metadata: { reader: { title: 'Allowed', resourceIds: ['refused-fixture'], topicKey: 'refused-fixture' },
  recipe: { key: 'refused-fixture' }, style: { code: 'refused-fixture' }, showcaseIntake: { key: 'refused-fixture' } }, policy })).outcome, 'approved');
// An unusable term list holds the submission (the gate never fails open).
assert.equal((await screenForPublication({ metadata: { reader: { title: 'Allowed' } }, policy, screen: () => { throw new Error('unavailable'); } })).outcome, 'held');
assertions += 2;

assert.equal((await screenForPublication({ metadata: { vibeTags: ['refused-fixture'] }, policy })).outcome, 'rejected');
assertions++;
const media = [{ url: 'https://recipe.invalid/a.jpg', kind: 'image' }];
const fixtures = [{ text_content: 'ordinary', media, metadata: {} }];
for (const [namespace, fields] of Object.entries(RECIPE_PUBLIC_TEXT_FIELDS)) {
  fixtures.push({ text_content: 'body é\n😀', media, metadata: { vibeTags: ['freeform', 'é😀'], [namespace]: Object.fromEntries(fields.map((key, index) => [key,
    key.endsWith('Tags') || key === 'tags' ? ['blue', '愛', '😀'] : `${key} é ${index}`])) } });
}
const worker = new URL('../../embed-worker/rora_embed_worker.py', import.meta.url).pathname;
const python = `import ast, hashlib, json, sys
from typing import List, Tuple
source = ast.parse(open(sys.argv[1]).read())
wanted = {'extract_screenable_media', 'post_source_revision', 'release_publication_hold'}
module = ast.Module(body=[n for n in source.body if isinstance(n, ast.FunctionDef) and n.name in wanted], type_ignores=[])
SCREENABLE_IMAGE = ('.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp')
SCREENABLE_VIDEO = ('.mp4', '.webm', '.mov', '.m4v')
exec(compile(module, sys.argv[1], 'exec'))
class Cursor:
    rowcount = 1
    def execute(self, *args): pass
posts = json.load(sys.stdin)
revisions = [post_source_revision(p) for p in posts]
p = posts[1]
gate = {'hold': True, 'reasonCodes': [], 'holdReason': 'uncertain_result', 'checks': {'sourceRevision': revisions[1], 'policy': {'active': True}, 'hardPolicy': {'ran': True}, 'text': {'enabled': True}, 'media': {'required': True}}}
p['metadata']['moderationGate'] = gate
snapshot = {'post': p, 'state': {'metadata': {'publicationGate': gate}}}
current = release_publication_hold(Cursor(), 1, snapshot=snapshot, verdict={'action': 'pass', 'completed': 1})
p['metadata']['reader']['title'] = 'edited after the text check'
stale = release_publication_hold(Cursor(), 1, snapshot=snapshot, verdict={'action': 'pass', 'completed': 1})
print(json.dumps({'revisions': revisions, 'current': current, 'stale': stale}))`;
const result = JSON.parse(execFileSync('python3', ['-c', python, worker], { input: JSON.stringify(fixtures), encoding: 'utf8' }));
assert.deepEqual(result.revisions, fixtures.map((post) => sourceRevisionFor({ text: post.text_content, mediaUrls: post.media, metadata: post.metadata })));
assert.equal(result.current, true);
assert.equal(result.stale, false);
assertions += 3;
process.stdout.write(JSON.stringify({ assertions, passed: assertions, workerRevisionParity: true, staleMetadataRelease: false }) + '\n');
