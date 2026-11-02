import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformSync } from 'esbuild';
const source = readFileSync(new URL('../../src/platform/ComposerRecoveryExit.jsx', import.meta.url), 'utf8')
  .replace("import { useState } from 'react';", '').replace('export default ', '');
const { code } = transformSync(source, { loader: 'jsx', jsx: 'transform' });
const Component = Function('React', 'useState', code+'\nreturn ComposerRecoveryExit;')(React, value => [value, () => {}]);
for (const canRetry of [false, true]) test(`actual recovery component, upload retry=${canRetry}: honest local exit, no publication/scan claim`, () => {
  const html = renderToStaticMarkup(React.createElement(Component, { stages: {
    recovery: 'Upload not confirmed', uploadRecovery: true, uploadCanRetry: canRetry,
  } }));
  assert.match(html, /remove the file/); assert.match(html, /Keep this draft/);
  assert.equal(html.includes('Retry upload'), canRetry);
  assert.doesNotMatch(html, /Use draft for a new post|scan|review|delivering/i);
  if (canRetry) { assert.match(html, /min-height:48px/); assert.match(html, /min-width:48px/); }
});
test('uncertain publication still offers the existing explicit separate-post exit', () => {
  const html = renderToStaticMarkup(React.createElement(Component, { stages: { recovery: 'Unknown publication' } }));
  assert.match(html, /Use draft for a new post/); assert.doesNotMatch(html, /Retry upload/);
});
