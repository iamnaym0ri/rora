import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const hash = value => createHash('sha256').update(value).digest('hex');

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rora-artifact-guard-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const legal = path.join(root, 'shared/legal');
  await fs.mkdir(legal, { recursive: true });
  await fs.copyFile(new URL('../../shared/legal/releaseGuard.mjs', import.meta.url), path.join(legal, 'releaseGuard.mjs'));
  const documents = Object.fromEntries(['terms', 'privacy'].map(kind => {
    const content = { title: kind, sections: [] }, contentText = JSON.stringify(content);
    return [kind, { id: kind, kind, content, contentText, sha256: hash(contentText) }];
  }));
  const catalog = { current: { terms: 'terms', privacy: 'privacy' }, documents };
  const release = { activationAllowed: false, effectiveDate: null, sourceBindings: { 'reader.js': hash('reviewed source') } };
  const save = async () => {
    await fs.writeFile(path.join(legal, 'catalog.json'), JSON.stringify(catalog));
    await fs.writeFile(path.join(legal, 'release.json'), JSON.stringify(release));
  };
  await fs.writeFile(path.join(root, 'reader.js'), 'reviewed source');
  await save();
  return { root, catalog, release, save, guard: await import(pathToFileURL(path.join(legal, 'releaseGuard.mjs')).href) };
}

test('source drift names the offending file; a reviewed fingerprint repairs the build without activating policies', async t => {
  const f = await fixture(t);
  assert.doesNotThrow(() => f.guard.assertLegalArtifactIntegrity());
  await fs.writeFile(path.join(f.root, 'reader.js'), 'reviewed UI change');
  assert.throws(() => f.guard.assertLegalArtifactIntegrity(), error => {
    assert.equal(error.code, 'legal_artifact_mismatch');
    assert.deepEqual(error.issues, ['source_mismatch:reader.js']);
    assert.match(error.message, /source_mismatch:reader\.js/);
    return true;
  });
  f.release.sourceBindings['reader.js'] = hash('reviewed UI change');
  await f.save();
  assert.doesNotThrow(() => f.guard.assertLegalArtifactIntegrity());
  assert.throws(() => f.guard.assertLegalReleaseReady(), { code: 'legal_release_not_ready' });
});

test('missing sources and changed policy bodies still fail with specific diagnostics', async t => {
  const f = await fixture(t);
  await fs.unlink(path.join(f.root, 'reader.js'));
  assert.throws(() => f.guard.assertLegalArtifactIntegrity(), /source_missing:reader\.js/);
  await fs.writeFile(path.join(f.root, 'reader.js'), 'reviewed source');
  f.catalog.documents.privacy.content.sections.push({ title: 'Unapproved change' });
  await f.save();
  assert.throws(() => f.guard.assertLegalArtifactIntegrity(), error => {
    assert.deepEqual(error.issues, ['privacy_content_mismatch']);
    assert.match(error.message, /privacy_content_mismatch/);
    return true;
  });
});
