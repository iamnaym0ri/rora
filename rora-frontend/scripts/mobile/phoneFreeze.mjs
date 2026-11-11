#!/usr/bin/env node
// Phone UI freeze (owner decisions, 10 Nov 2026).
//
// 1. The phone APPS (Android and iPhone) are frozen at the reference release.
// 2. The WEBSITE on phones (and, for now, tablets) is frozen too. It mirrors the app and is not
//    desktop work. Only the desktop layout of the website is open for development.
//
// Both are enforced as byte identity, plus one runtime check:
//   app        the phone bundle (vite.mobile.config.mjs, mode native-trial) is byte-identical
//              to the reference; the native shells and every locked dependency are unchanged.
//   web-phone  the website build with desktop compiled out (VITE_RORA_DESKTOP='0') is
//              byte-identical to the reference. That is every byte a phone or tablet browser can run.
//   gate       (command `gate`) the real website build is loaded in Chromium at phone and tablet
//              sizes, and none of the files built from src/desktop/ may be requested; at desktop
//              size they load.
//
//   node scripts/mobile/phoneFreeze.mjs check      app + web-phone + native + dependencies (about 1 min)
//   node scripts/mobile/phoneFreeze.mjs gate       the runtime desktop gate in a real browser
//   node scripts/mobile/phoneFreeze.mjs record --approved-phone-release <git ref>
//       ONLY for an owner-approved phone release (app or website-on-phone change), after the
//       phones are retested. The working tree must equal <ref> for rora-frontend/ and shared/.
//
// The desktop entry gate, written inline so both phone builds delete it at build time:
//   if (import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0'
//       && !matchMedia('(max-width: 599.98px)').matches && !matchMedia(MAIN_TABLET_MEDIA_QUERY).matches) import('./desktop/…');
// Desktop is everything that is neither Rora's phone layout nor its tablet-like layout (DESKTOP_QUERY below).
// See ../../PHONE-FREEZE.md.
import { build, preview } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withStartScreen } from './startScreen.mjs';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repo = path.resolve(frontend, '..');
const MANIFEST = path.join(frontend, 'phone-freeze.json');
const APP_OUT = path.join(frontend, 'dist-mobile'); // vite.mobile.config.mjs always writes here (closeBundle copies public/)
const NATIVE_PATHS = ['rora-frontend/android', 'rora-frontend/ios', 'rora-frontend/capacitor.config.ts'];
export const DESKTOP_QUERY = 'neither (max-width: 599.98px) nor MAIN_TABLET_MEDIA_QUERY (src/main/utils/tabletMedia.js)';
// Fixed, like-for-like build inputs. Neither profile is a store or production profile, and neither ships.
const APP_PROFILE = {
  RORA_RELEASE_CHANNEL: 'release', VITE_BACKEND_URL: 'https://api.rorasocial.com', VITE_MOBILE_SITE_ORIGIN: 'https://app.rorasocial.com',
  RORA_APP_ID: 'com.rorasocial.app', RORA_APP_NAME: 'Rora', RORA_LINK_HOST: 'app.rorasocial.com', RORA_APP_VERSION: '1.0.0', RORA_APP_BUILD: '2',
};
const WEB_PROFILE = { VITE_BACKEND_URL: 'https://api.rorasocial.com', VITE_API_BASE_URL: 'https://api.rorasocial.com' };
const VIEWPORTS = [
  { name: 'phone 390x844', width: 390, height: 844, isMobile: true, hasTouch: true, desktop: false },
  { name: 'phone 412x915', width: 412, height: 915, isMobile: true, hasTouch: true, desktop: false },
  { name: 'tablet 820x1180', width: 820, height: 1180, isMobile: true, hasTouch: true, desktop: false },
  { name: 'tablet 1180x820', width: 1180, height: 820, isMobile: true, hasTouch: true, desktop: false },
  { name: 'tablet 1366x1024', width: 1366, height: 1024, isMobile: true, hasTouch: true, desktop: false },
  { name: 'desktop 1440x900', width: 1440, height: 900, isMobile: false, hasTouch: false, desktop: true },
];

const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const sha256 = data => createHash('sha256').update(data).digest('hex');

function hashTree(dir) {
  const files = {};
  (function walk(d) {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else files[path.relative(dir, full).split(path.sep).join('/')] = sha256(readFileSync(full));
    }
  })(dir);
  const sorted = Object.fromEntries(Object.keys(files).sort().map(k => [k, files[k]]));
  return { files: sorted, combined: sha256(Object.entries(sorted).map(([k, v]) => `${v}  ${k}`).join('\n')) };
}

// Runs one Vite build with a scrubbed environment: only `profile` reaches it, and no .env* file does.
async function isolatedBuild(profile, inlineConfig) {
  const saved = { ...process.env };
  const emptyEnvDir = mkdtempSync(path.join(os.tmpdir(), 'rora-freeze-env-'));
  const cwd = process.cwd();
  try {
    for (const key of Object.keys(process.env)) if (/^(VITE_|RORA_)/.test(key)) delete process.env[key];
    Object.assign(process.env, profile);
    process.chdir(frontend);
    await build({ envDir: emptyEnvDir, logLevel: 'error', ...inlineConfig });
  } finally {
    process.chdir(cwd);
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
    rmSync(emptyEnvDir, { recursive: true, force: true });
  }
}

async function buildApp() {
  try {
    await isolatedBuild(APP_PROFILE, { configFile: path.join(frontend, 'vite.mobile.config.mjs'), mode: 'native-trial' });
    // Exactly as scripts/mobile/build.mjs: the app's start screen goes into the app's index.html after the build.
    const appIndex = path.join(APP_OUT, 'index.html');
    writeFileSync(appIndex, withStartScreen(readFileSync(appIndex, 'utf8')));
    return hashTree(APP_OUT);
  } catch (error) {
    // vite.mobile.config's closeBundle runs even after a failed build and masks the real cause.
    throw new Error(`the phone build itself failed. Most often a legally sealed file (shared/legal/release.json binds it by hash) was edited; run \`npm run build:mobile\` to see the cause.\n  (${error.message.split('\n')[0]})`);
  } finally {
    rmSync(APP_OUT, { recursive: true, force: true }); // reference profile: never leave it where cap sync could ship it
  }
}

// The website with desktop compiled out: exactly what a phone or tablet browser can execute.
async function buildWebPhone() {
  const out = mkdtempSync(path.join(os.tmpdir(), 'rora-freeze-web-'));
  try {
    await isolatedBuild({ ...WEB_PROFILE, VITE_RORA_DESKTOP: '0' }, {
      configFile: path.join(frontend, 'vite.config.js'), mode: 'production',
      build: { outDir: out, emptyOutDir: true },
    });
    return hashTree(out);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

function lockedPackages(text) {
  const lock = JSON.parse(text);
  return Object.fromEntries(Object.entries(lock.packages || {}).filter(([key]) => key !== '')
    .map(([key, v]) => [key, `${v.version || ''} ${v.integrity || v.resolved || ''}`]));
}

function nativeAndDependencyFindings(commit) {
  const findings = [];
  const changed = git('diff', '--name-only', commit, '--', ...NATIVE_PATHS).split('\n').filter(Boolean);
  const untracked = git('ls-files', '--others', '--exclude-standard', '--', ...NATIVE_PATHS).split('\n').filter(Boolean);
  for (const f of [...changed, ...untracked]) findings.push(`app: native shell changed: ${f}`);
  const before = lockedPackages(git('show', `${commit}:rora-frontend/package-lock.json`));
  const now = lockedPackages(readFileSync(path.join(frontend, 'package-lock.json'), 'utf8'));
  for (const [pkg, locked] of Object.entries(before)) {
    if (!(pkg in now)) findings.push(`app + web-phone: dependency removed: ${pkg}`);
    else if (now[pkg] !== locked) findings.push(`app + web-phone: dependency changed: ${pkg} (${locked.split(' ')[0]} -> ${now[pkg].split(' ')[0]})`);
  }
  return findings;
}

function compare(label, ref, now, findings) {
  for (const f of Object.keys(ref.files)) if (!(f in now.files)) findings.push(`${label}: file missing: ${f}`);
  for (const [f, h] of Object.entries(now.files)) {
    if (!(f in ref.files)) findings.push(`${label}: file added: ${f}`);
    else if (ref.files[f] !== h) findings.push(`${label}: file changed: ${f}`);
  }
}

async function check() {
  if (!existsSync(MANIFEST)) throw new Error('phone-freeze.json is missing: the phone UI has no recorded reference');
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const { commit, ref } = manifest.reference;
  const findings = nativeAndDependencyFindings(commit);
  const app = await buildApp();
  compare('app (phone apps)', manifest.targets.app.bundle, app, findings);
  const web = await buildWebPhone();
  compare('web-phone (website on phones and tablets)', manifest.targets.webPhone.bundle, web, findings);
  if (!findings.length) {
    console.log(`PHONE UI FREEZE: PASS against ${ref} (${commit.slice(0, 12)}).`);
    console.log(`  app        byte-identical: ${Object.keys(app.files).length} files, ${app.combined.slice(0, 16)}; native shells and locked dependencies unchanged`);
    console.log(`  web-phone  byte-identical: ${Object.keys(web.files).length} files, ${web.combined.slice(0, 16)}`);
    return 0;
  }
  console.error(`PHONE UI FREEZE: FAIL. This change reaches the phones (reference ${ref}, ${commit.slice(0, 12)}):`);
  for (const f of findings.slice(0, 40)) console.error(`  - ${f}`);
  if (findings.length > 40) console.error(`  ... and ${findings.length - 40} more`);
  console.error('\nDesktop-only code goes in rora-frontend/src/desktop/ and is entered only through the gate:');
  console.error(`  if (import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0'`);
  console.error(`      && !matchMedia('(max-width: 599.98px)').matches && !matchMedia(MAIN_TABLET_MEDIA_QUERY).matches) import('./desktop/...');`);
  console.error(`Shared files you changed: git diff --stat ${commit.slice(0, 12)} -- rora-frontend/src rora-frontend/public ':!rora-frontend/src/desktop'`);
  console.error('See rora-frontend/PHONE-FREEZE.md. Changing what phones show needs an owner-approved phone release.');
  return 1;
}

// Runtime: in a real browser, phones and tablets never request a file built from src/desktop/.
async function gate() {
  const { chromium } = await import('@playwright/test');
  const out = mkdtempSync(path.join(os.tmpdir(), 'rora-freeze-gate-'));
  let server; let browser;
  try {
    await isolatedBuild(WEB_PROFILE, {
      configFile: path.join(frontend, 'vite.config.js'), mode: 'production',
      build: { outDir: out, emptyOutDir: true, manifest: 'gate-manifest.json' },
    });
    const viteManifest = JSON.parse(readFileSync(path.join(out, 'gate-manifest.json'), 'utf8'));
    // Every output file reachable only from a src/desktop/ module (the module, its CSS and assets).
    const desktopFiles = new Set();
    for (const [src, chunk] of Object.entries(viteManifest)) {
      if (!src.startsWith('src/desktop/')) continue;
      for (const f of [chunk.file, ...(chunk.css || []), ...(chunk.assets || [])]) desktopFiles.add(`/${f}`);
    }
    if (!desktopFiles.size) { console.log('PHONE UI GATE: PASS (no desktop modules exist yet; nothing can load on phones or tablets).'); return 0; }
    server = await preview({ root: frontend, configFile: false, logLevel: 'error', build: { outDir: out }, preview: { port: 0, host: '127.0.0.1', strictPort: false } });
    const base = server.resolvedUrls.local[0];
    browser = await chromium.launch();
    const failures = []; let desktopLoaded = false;
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch });
      const page = await context.newPage();
      await page.route(url => !url.href.startsWith(base), r => r.abort()); // never touch production
      const requested = [];
      page.on('request', r => requested.push(new URL(r.url()).pathname));
      for (const route of ['/', '/login']) {
        await page.goto(new URL(route, base).href, { waitUntil: 'load' }).catch(() => {});
        await page.waitForTimeout(1500);
      }
      const hits = requested.filter(p => desktopFiles.has(p));
      if (vp.desktop) desktopLoaded = hits.length > 0;
      else if (hits.length) failures.push(`${vp.name}: loaded desktop files ${[...new Set(hits)].join(', ')}`);
      await context.close();
    }
    if (failures.length) {
      console.error('PHONE UI GATE: FAIL. Desktop code loads on a phone or tablet:');
      for (const f of failures) console.error(`  - ${f}`);
      console.error('Gate every desktop entry with the phone and tablet queries (rora-frontend/PHONE-FREEZE.md).');
      return 1;
    }
    console.log(`PHONE UI GATE: PASS. ${desktopFiles.size} desktop file(s): none requested at phone or tablet sizes; ${desktopLoaded ? 'loaded at desktop size' : 'NOT loaded at desktop size (check that the desktop entry is reached)'}.`);
    return 0;
  } finally {
    await browser?.close();
    await server?.close();
    rmSync(out, { recursive: true, force: true });
  }
}

async function record(refName) {
  if (!refName) throw new Error('record needs --approved-phone-release <git ref> (an owner-approved phone release)');
  const commit = git('rev-parse', '--verify', `${refName}^{commit}`).trim();
  const allowed = new Set(['rora-frontend/phone-freeze.json', 'rora-frontend/scripts/mobile/phoneFreeze.mjs', 'rora-frontend/PHONE-FREEZE.md', 'rora-frontend/package.json']);
  const dirty = git('diff', '--name-only', commit, '--', 'rora-frontend', 'shared').split('\n').filter(Boolean).filter(f => !allowed.has(f));
  if (dirty.length) throw new Error(`the working tree differs from ${refName} in phone inputs; record only from that release:\n  ${dirty.slice(0, 20).join('\n  ')}`);
  const app = await buildApp();
  const web = await buildWebPhone();
  const manifest = {
    note: 'Phone UI freeze (owner, 10 Nov 2026): phone apps AND the website on phones/tablets. Re-record ONLY for an owner-approved phone release. See PHONE-FREEZE.md.',
    reference: { ref: refName, commit },
    desktopQuery: DESKTOP_QUERY,
    recordedWith: { node: process.version, platform: process.platform },
    targets: {
      app: { profile: APP_PROFILE, bundle: app },
      webPhone: { profile: { ...WEB_PROFILE, VITE_RORA_DESKTOP: '0' }, bundle: web },
    },
  };
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Recorded ${refName} (${commit.slice(0, 12)}): app ${Object.keys(app.files).length} files ${app.combined.slice(0, 16)}; web-phone ${Object.keys(web.files).length} files ${web.combined.slice(0, 16)}.`);
  return 0;
}

// An owner-approved change to what phone/tablet BROWSERS show (for example web-phone parity with the
// app). The app must still be byte-identical, with its native shells and locked dependencies
// unchanged. Only the web-phone reference is re-recorded.
async function recordWebPhone(note) {
  if (!note) throw new Error('record-web-phone needs --approved-web-phone-change "<what the owner approved>"');
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const findings = nativeAndDependencyFindings(manifest.reference.commit);
  const app = await buildApp();
  compare('app (phone apps)', manifest.targets.app.bundle, app, findings);
  if (findings.length) throw new Error(`the app is not unchanged, so this is not a website-only change:\n  ${findings.slice(0, 20).join('\n  ')}`);
  const web = await buildWebPhone();
  const head = git('rev-parse', 'HEAD').trim();
  const dirty = git('status', '--porcelain', '--', 'rora-frontend', 'shared').split('\n').filter(Boolean).length > 0;
  manifest.targets.webPhone = {
    profile: { ...WEB_PROFILE, VITE_RORA_DESKTOP: '0' },
    approvedChange: { note, baseCommit: head, workingTreeDirty: dirty },
    bundle: web,
  };
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Recorded the web-phone reference (${note}): ${Object.keys(web.files).length} files ${web.combined.slice(0, 16)}. App unchanged: ${app.combined.slice(0, 16)}.`);
  return 0;
}

const [command = 'check', flag, value] = process.argv.slice(2);
try {
  process.exitCode = command === 'record' && flag === '--approved-phone-release' ? await record(value)
    : command === 'check' ? await check()
    : command === 'gate' ? await gate()
    : command === 'record-web-phone' && flag === '--approved-web-phone-change' ? await recordWebPhone(value)
    : (console.error('usage: phoneFreeze.mjs check | gate | record --approved-phone-release <git ref> | record-web-phone --approved-web-phone-change "<note>"'), 2);
} catch (error) {
  console.error(`PHONE UI FREEZE: ERROR. ${error.stack || error.message}`);
  process.exitCode = 2;
}
