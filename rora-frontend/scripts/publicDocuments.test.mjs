import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { renderPublicDocuments, publicDocumentRoutes, assertPublicDocumentsPinCurrent, PUBLIC_DOCUMENTS_AS_OF, PUBLIC_DOCUMENTS_PINNED_FOR }
  from './publicDocumentsPlugin.mjs';
import { isInfoPath, infoOrigin } from '../src/pages/legal/infoNavigation.js';

const root = new URL('../', import.meta.url);
const template = '<!doctype html><html lang="en"><head><title>Rora</title></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>';
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;');

test('public documents render every section without account state or a network request', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Public render attempted a network request'); };
  try {
    const pages = await renderPublicDocuments(root, template);
    const catalog = JSON.parse(await readFile(new URL('../shared/legal/catalog.json', root), 'utf8'));
    const notices = JSON.parse(await readFile(new URL('src/pages/legal/archive/notices.json', root), 'utf8'));
    assert.equal(pages.length, 8 + Object.keys(catalog.documents).length + Object.keys(catalog.upcoming).length + notices.length);
    assert.equal(new Set(pages.map(page => page.fileName)).size, pages.length);
    for (const page of pages) {
      assert.match(page.html, /<main class="public-document">/);
      assert.doesNotMatch(page.html, /<button|<form|Accept and Continue|<div id="root"><\/div>/);
      assert.match(page.html, /href="\/public-documents.css"/);
      assert.match(page.html, /src="\/assets\/app.js"/);
    }
    for (const kind of ['terms', 'privacy']) {
      const doc = catalog.documents[catalog.current[kind]];
      const page = pages.find(page => page.url === `/${kind}`);
      for (const section of doc.content.sections) {
        assert.ok(page.html.includes(`id="${section.id}"`));
        for (const paragraph of section.paragraphs) assert.ok(page.html.includes(escape(paragraph)), `${kind}: ${section.id}`);
      }
    }
    const child = pages.find(page => page.url === '/child-safety');
    assert.match(child.html, /Child sexual abuse and exploitation is prohibited/);
    assert.match(child.html, /rora-contact@rorasocial.com/);
    const guidelines = pages.find(page => page.url === '/community-guidelines');
    assert.match(guidelines.html, /Nudity and sexual content are not allowed/);
    assert.match(guidelines.html, /Private conversations and private Verses/);
    for (const doc of Object.values(catalog.documents)) {
      const page = pages.find(page => page.url === `/legal/history?document=${encodeURIComponent(doc.id)}`);
      assert.ok(page.html.includes(escape(doc.version)));
      assert.ok(page.html.includes(escape(doc.content.sections.at(-1).paragraphs.at(-1))));
    }
  } finally { globalThis.fetch = originalFetch; }
});

test('public routes preserve safe return origins without widening protected routes', () => {
  for (const path of ['/terms', '/privacy', '/contact', '/community-guidelines', '/child-safety', '/delete-account', '/legal/upcoming', '/legal/history']) {
    assert.equal(isInfoPath(path), true);
    assert.equal(isInfoPath(`${path}/`), true);
    assert.equal(isInfoPath(`${path}/private`), false);
  }
  for (const path of ['/settings', '/main/messages', '/main/feed', '//evil.test/terms']) assert.equal(isInfoPath(path), false);
  assert.equal(infoOrigin({ state: { infoOrigin: { pathname: '//evil.test/' } } }), null);
  assert.equal(infoOrigin({ state: { infoOrigin: { pathname: '/community-guidelines' } } }), null);
  // An SSR request has no navigation history. The browser test covers return
  // to the original form with its values still in memory.
  assert.equal(infoOrigin({ state: { infoOrigin: { pathname: '/register', search: '?next=/app' } } }), null);
});

test('hosting resolves every generated document before the SPA fallback and retains deploy guard', async () => {
  const config = JSON.parse(await readFile(new URL('vercel.json', root), 'utf8'));
  assert.equal(config.git.deploymentEnabled, false);
  const routes = await publicDocumentRoutes(root);
  for (const route of routes) {
    const url = new URL(route.url, 'https://rorasocial.com');
    let target;
    for (const rule of config.rewrites) {
      const source = rule.source.replace(':page(history|upcoming)', '(?<page>history|upcoming)');
      const match = url.pathname.match(new RegExp(`^${source}$`));
      if (!match) continue;
      const groups = { ...match.groups };
      if (rule.has && !rule.has.every(condition => {
        if (condition.type !== 'query') return false;
        const queryMatch = (url.searchParams.get(condition.key) || '').match(new RegExp(`^(?:${condition.value})$`));
        if (!queryMatch) return false;
        Object.assign(groups, queryMatch.groups);
        return true;
      })) continue;
      target = rule.destination.replace(/:(page|document)/g, (_, key) => groups[key]);
      break;
    }
    assert.equal(target, `/${route.fileName}`, route.url);
  }
});

// #2956 (option A): the prerender is pinned to 2026-12-01; the pin must fail loudly the moment the catalog carries a
// revision that takes effect after it, so the static pages can never silently keep serving an older revision.
test('the prerender pin (2026-12-01) still covers every revision in the catalog', async () => {
  const catalog = JSON.parse(await readFile(new URL('../shared/legal/catalog.json', root), 'utf8'));
  assert.equal(PUBLIC_DOCUMENTS_AS_OF, '2026-12-01T12:00:00Z');
  assert.doesNotThrow(() => assertPublicDocumentsPinCurrent(catalog),
    'A legal revision takes effect after the public-documents pin (#2956): re-decide the pin before shipping this catalog');
  const later = structuredClone(catalog);
  later.documents['privacy:2027-01-15.r21:0000000000000000'] = { id: 'privacy:2027-01-15.r21:0000000000000000', effectiveDate: '2027-01-15' };
  assert.throws(() => assertPublicDocumentsPinCurrent(later),
    /prerendered as of 2026-12-01 \(pinned, #2956\), but privacy:2027-01-15\.r21:0000000000000000 takes effect 2027-01-15/);
  // The pair the pin was set for (2 Dec) and anything already in effect at the pin pass.
  assert.equal(PUBLIC_DOCUMENTS_PINNED_FOR, '2026-12-02');
});

test('the pin covers only the render: the build clock is untouched afterwards', async () => {
  const before = Date.now();
  await renderPublicDocuments(root, template);
  assert.ok(Date.now() >= before && Date.now() - before < 120_000);
  assert.notEqual(Date.now(), Date.parse(PUBLIC_DOCUMENTS_AS_OF));
});
