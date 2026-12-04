import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { renderPublicDocuments, publicDocumentRoutes, publicDocumentsLogLine, PUBLIC_DOCUMENTS_FORBIDDEN }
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
    // #2962 (option B): /terms and /privacy carry the pair in effect today (the server's selection since 2 Dec).
    for (const kind of ['terms', 'privacy']) {
      const doc = catalog.documents[pages.pair.current[kind]];
      assert.ok(pages.find(page => page.url === `/${kind}`).html.includes(`Version ${escape(doc.version)}. Effective ${doc.effectiveDate}.`));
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

// #2962 (owner, 4 Dec 2026, option B): the static pages render the pair in effect at build time, worked out from the
// bundled catalog and the day alone (the server switches at 00:00 UTC on the effective date).
const shiftedClock = async (iso, run) => {
  const RealDate = Date;
  const at = RealDate.parse(iso);
  globalThis.Date = class extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(at); }
    static now() { return at; }
  };
  try { return await run(); } finally { globalThis.Date = RealDate; }
};

test('the pair in effect follows the catalog: the bundled pair before the switch, the upcoming pair from 00:00 UTC that day', async () => {
  const catalog = JSON.parse(await readFile(new URL('../shared/legal/catalog.json', root), 'utf8'));
  const pages = await renderPublicDocuments(root, template);
  assert.deepEqual(pages.pair, { switched: true, effectiveDate: '2026-12-02', current: { ...catalog.upcoming }, upcoming: null });
  assert.equal(publicDocumentsLogLine(pages.pair),
    `public documents prerendered with the pair in effect: ${catalog.upcoming.terms}, ${catalog.upcoming.privacy} (in effect since 2026-12-02)`);
  const upcoming = pages.find(page => page.url === '/legal/upcoming');
  assert.match(upcoming.html, /No update is pending\./);
  // One second before the switch the bundled pair is in effect, and the readers never wait for a server.
  const before = await shiftedClock('2026-12-01T23:59:59Z', () => renderPublicDocuments(root, template));
  assert.equal(before.pair.switched, false);
  assert.deepEqual(before.pair.current, { ...catalog.current });
  assert.ok(before.find(page => page.url === '/privacy').html.includes(`Last updated ${catalog.documents[catalog.current.privacy].version}`));
});

test('the same catalog prerenders the same bytes on any later day: 1 January changes nothing (no clock year)', async () => {
  const today = await renderPublicDocuments(root, template);
  for (const day of ['2027-01-01T00:00:01Z', '2031-06-15T12:00:00Z']) {
    const later = await shiftedClock(day, () => renderPublicDocuments(root, template));
    assert.deepEqual(later.map(page => [page.fileName, page.html]), today.map(page => [page.fileName, page.html]), day);
  }
  for (const page of today) for (const pattern of PUBLIC_DOCUMENTS_FORBIDDEN) assert.doesNotMatch(page.html, pattern, page.fileName);
  // The app frame's footer and its waiting state are what the guard refuses.
  assert.ok(PUBLIC_DOCUMENTS_FORBIDDEN.some(pattern => pattern.test('<footer class="info-footer"><p>© 2027 rorasocial</p>')));
  assert.ok(PUBLIC_DOCUMENTS_FORBIDDEN.some(pattern => pattern.test('Loading the version in effect…')));
});
