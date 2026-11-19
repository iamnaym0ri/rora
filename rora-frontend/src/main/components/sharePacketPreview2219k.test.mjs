import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createContext, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformSync } from 'esbuild';

/**
 * Release 2.2.19k F1 (owner, 19 Nov: "i cant seem to open the share overlay
 * within a verse(the screen goes blank after its opened and i need to close
 * the whole app)").
 *
 * Inside a Verse the share sheet is mounted by verseNav, outside MainProvider.
 * Its post preview (SharePacketPreview) draws the Joined feed's own renderer,
 * and the Showcase/Reader cards' action row (RecipeActions) called useMain(),
 * which threw; with no error boundary React unmounted the whole app. The
 * preview now gives useMain() its own stand-in, and only inside the preview.
 *
 * The real modules are transformed in memory; the renderer under the preview
 * is a fixture that calls useMain() exactly as RecipeActions does.
 *
 * Run: node --test src/main/components/sharePacketPreview2219k.test.mjs
 */

const require = createRequire(import.meta.url);
const MainContext = createContext(null);

function load(file, imports = {}) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const code = transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(name => {
    if (Object.hasOwn(imports, name)) return { __esModule: true, ...imports[name] };
    if (['react', 'react/jsx-runtime'].includes(name)) return require(name);
    throw Error(`Unexpected import ${name}`);
  }, module, module.exports);
  return module.exports;
}

const mainHooks = load('../useMain.js', { './MainContext.jsx': { MainContext } });

// What RecipeActions does first: `const { user } = useMain();`
function CardActionsFixture() {
  const { user } = mainHooks.useMain();
  return createElement('span', { 'data-account': user ? String(user.id) : 'none' });
}

const SharePacketPreview = load('./SharePacketPreview.jsx', {
  '../utils/verseVisuals.js': { getVerseMeta: () => ({}) },
  '../feed/JoinedFeedPost.jsx': { default: CardActionsFixture },
  '../useMain.js': mainHooks,
}).default;

const packet = { packetId: 'showcase_wall:showcase_wall_post:1', verse: { verseKey: 'showcase_wall' } };

test('outside Main and outside a preview, useMain() still refuses', () => {
  assert.throws(() => renderToStaticMarkup(createElement(CardActionsFixture)), /useMain must be used within MainProvider/);
});

test('inside a Verse (no MainProvider) the share preview renders instead of throwing', () => {
  const html = renderToStaticMarkup(createElement(SharePacketPreview, { packet }));
  assert.match(html, /class="main-share-packet-preview"/);
  assert.match(html, /inert=""/);
  assert.match(html, /data-account="none"/, 'the static preview acts for no one');
});

test('inside Main the preview keeps the real Main context', () => {
  const html = renderToStaticMarkup(createElement(MainContext.Provider, { value: { user: { id: 7 } } },
    createElement(SharePacketPreview, { packet })));
  assert.match(html, /data-account="7"/);
});
