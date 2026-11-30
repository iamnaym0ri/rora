import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copyStaticSites, hashSite, rootPathsOutsideBase, staticSites, websiteRoot } from './staticSites.mjs';
import { publicDocumentPaths } from './publicDocumentsPlugin.mjs';

const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8');

test('2.2.19z.16: the website output carries /landing and /waitlist exactly as each site\'s committed dist', () => {
  const out = mkdtempSync(path.join(os.tmpdir(), 'rora-static-sites-'));
  try {
    const copied = copyStaticSites(out);
    assert.deepEqual(copied.map((site) => site.name), ['landing', 'waitlist', 'root']);
    for (const file of ['robots.txt', 'sitemap.xml']) {
      assert.equal(readFileSync(path.join(out, file), 'utf8'), readFileSync(path.join(websiteRoot, file), 'utf8'), file);
    }
    for (const site of staticSites) {
      const source = hashSite(site.source);
      const target = hashSite(path.join(out, site.name));
      assert.deepEqual(target.files, source.files, site.name);
      assert.ok(target.files['index.html'], site.name);
    }
    // A second copy would overwrite: refused, so public/ or the app can never silently shadow a site (or the reverse).
    assert.throws(() => copyStaticSites(out), /already exists/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('each site is built for its base and names no same-origin path outside it; no third-party font or script', () => {
  for (const site of staticSites) {
    assert.deepEqual(rootPathsOutsideBase(site), [], site.name);
    const html = readFileSync(path.join(site.source, 'index.html'), 'utf8');
    assert.match(html, new RegExp(`src="${site.base}assets/index-[A-Za-z0-9_-]+\\.js"`), site.name);
    assert.ok(!/fonts\.googleapis|fonts\.gstatic|<script(?![^>]*\bsrc=")/.test(html), site.name);
  }
  assert.match(read('../../rora-landing/vite.config.js'), /base: "\/landing\/"/);
  assert.match(read('../../rora-waitlist/vite.config.js'), /base: "\/waitlist\/"/);
});

test('only the website build copies them: postbuild runs before the bundle guard; the phone build and freeze never do', () => {
  const pkg = JSON.parse(read('../package.json'));
  assert.equal(pkg.scripts.postbuild, 'node scripts/staticSites.mjs && node scripts/assertPrivateDataPlaneBundle.mjs');
  for (const file of ['./mobile/build.mjs', './mobile/phoneFreeze.mjs', '../vite.mobile.config.mjs', '../vite.config.js']) {
    assert.ok(!read(file).includes('staticSites'), file);
  }
});

test('#2930: robots.txt allows all and names the sitemap; sitemap.xml lists /landing, /waitlist and the legal pages', () => {
  assert.deepEqual(Object.keys(hashSite(websiteRoot).files), ['robots.txt', 'sitemap.xml']);
  assert.equal(readFileSync(path.join(websiteRoot, 'robots.txt'), 'utf8'),
    'User-agent: *\nAllow: /\n\nSitemap: https://rorasocial.com/sitemap.xml\n');
  const sitemap = readFileSync(path.join(websiteRoot, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">\n/);
  const paths = [...sitemap.matchAll(/<loc>https:\/\/rorasocial\.com(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(paths, ['/landing', '/waitlist', ...publicDocumentPaths]);
  // Each listed page has its own rewrite (never the SPA); both files are real files, which Vercel serves before rewrites.
  const config = JSON.parse(read('../vercel.json'));
  for (const p of paths) {
    const rule = config.rewrites.find((row) => !row.has && !row.missing && row.source === p);
    assert.ok(rule && rule.destination !== '/index.html', p);
  }
  assert.deepEqual(config.headers.find((row) => row.source === '/sitemap.xml')?.headers, [{ key: 'Content-Type', value: 'text/xml; charset=utf-8' }]);
  // Not in public/: the phone app build copies public/ into the app (vite.mobile.config.mjs closeBundle).
  for (const file of ['robots.txt', 'sitemap.xml']) assert.ok(!readdirSync(new URL('../public', import.meta.url)).includes(file), file);
});
