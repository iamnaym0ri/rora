import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { installDevelopmentUuid, websiteCryptoPlugin } from './websiteCrypto.mjs';
import websiteConfig from '../../vite.website.config.mjs';

test('fallback generates version-4 UUIDs using fresh secure bytes on every call', () => {
  let calls = 0;
  const crypto = { getRandomValues(bytes) {
    assert.strictEqual(this, crypto);
    assert.equal(bytes.byteLength, 16);
    return bytes.fill(calls++ === 0 ? 0 : 255);
  } };
  assert.equal(installDevelopmentUuid({ crypto }), true);
  assert.equal(crypto.randomUUID(), '00000000-0000-4000-8000-000000000000');
  assert.equal(crypto.randomUUID(), 'ffffffff-ffff-4fff-bfff-ffffffffffff');
  assert.equal(calls, 2);
});

test('the native UUID implementation is preserved', () => {
  const randomUUID = () => 'native';
  const crypto = { randomUUID, getRandomValues() { throw new Error('must not replace native UUID'); } };
  assert.equal(installDevelopmentUuid({ crypto }), false);
  assert.strictEqual(crypto.randomUUID, randomUUID);
});

test('no insecure random-number fallback is installed', () => {
  assert.equal(installDevelopmentUuid({}), false);
  const crypto = {};
  assert.equal(installDevelopmentUuid({ crypto }), false);
  assert.equal(crypto.randomUUID, undefined);
});

test('the injected classic script works without module imports before app scripts', () => {
  const plugin = websiteCryptoPlugin();
  assert.equal(plugin.apply, 'serve');
  const [tag] = plugin.transformIndexHtml();
  assert.equal(tag.injectTo, 'head-prepend');
  assert.equal(tag.attrs.type, undefined);
  const crypto = { getRandomValues: bytes => bytes.fill(0) };
  vm.runInNewContext(tag.children, { crypto });
  assert.equal(crypto.randomUUID(), '00000000-0000-4000-8000-000000000000');
});

test('production and native build configurations exclude the development plugin', () => {
  for (const mode of ['production', 'native-trial']) {
    const config = websiteConfig({ command: 'build', mode });
    assert.equal(config.plugins.some(plugin => plugin?.name === 'rora-local-development-uuid'), false);
  }
});
