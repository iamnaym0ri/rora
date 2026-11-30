// The two static sites the website serves from its own output (owner, 30 Nov 2026, #2925; they replace the separate
// Vercel projects rora-landing-page and rora-waitlist):
//   rora-landing/dist  -> dist/landing   https://rorasocial.com/landing   (vite base /landing/)
//   rora-waitlist/dist -> dist/waitlist  https://rorasocial.com/waitlist  (vite base /waitlist/)
// Each site's dist/ is committed; rebuild it in its own folder with `npm ci && npx vite build` (reproducible byte for
// byte). This runs only in the website build (package.json postbuild, before the bundle guard). The phone app build
// (scripts/mobile/build.mjs) and the phone freeze (scripts/mobile/phoneFreeze.mjs) call Vite directly and never run it.
// vercel.json rewrites /landing(/) and /waitlist(/) to each index.html; every other file is served as a static file.
// website-root/ (robots.txt, sitemap.xml; #2930) is copied to the output root the same way: never via public/, which the
// phone app build also copies into the app.
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontend = fileURLToPath(new URL('..', import.meta.url));
export const staticSites = [
  { name: 'landing', base: '/landing/', source: path.join(frontend, '..', 'rora-landing', 'dist') },
  { name: 'waitlist', base: '/waitlist/', source: path.join(frontend, '..', 'rora-waitlist', 'dist') },
];

export const websiteRoot = path.join(frontend, 'website-root');

export function hashSite(dir) {
  const files = {};
  (function walk(d) {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else files[path.relative(dir, full).split(path.sep).join('/')] = createHash('sha256').update(readFileSync(full)).digest('hex');
    }
  })(dir);
  const sorted = Object.fromEntries(Object.keys(files).sort().map((k) => [k, files[k]]));
  const combined = createHash('sha256').update(Object.entries(sorted).map(([k, v]) => `${v}  ${k}`).join('\n')).digest('hex');
  return { files: sorted, combined };
}

// Every same-origin path a site's HTML, CSS or JS names must sit under its base, or it would load the website's file
// (or the SPA) instead of the site's own.
export function rootPathsOutsideBase(site) {
  const found = [];
  const { files } = hashSite(site.source);
  for (const file of Object.keys(files).filter((f) => /\.(html|css|js)$/.test(f))) {
    const text = readFileSync(path.join(site.source, file), 'utf8');
    const patterns = [/(?:src|href)="(\/[^"/][^"]*)"/g, /url\(["']?(\/[^"')/][^"')]*)["']?\)/g, /["'`](\/(?:assets|fonts|images)\/[^"'`]*)["'`]/g];
    for (const pattern of patterns) for (const match of text.matchAll(pattern)) if (!match[1].startsWith(site.base)) found.push(`${file}: ${match[1]}`);
  }
  return found;
}

export function copyStaticSites(outDir) {
  const copied = [];
  for (const site of staticSites) {
    if (!existsSync(path.join(site.source, 'index.html'))) throw new Error(`${site.name}: ${site.source}/index.html is missing (build the site and commit its dist/)`);
    const outside = rootPathsOutsideBase(site);
    if (outside.length) throw new Error(`${site.name}: paths outside ${site.base}: ${outside.join(', ')}`);
    const target = path.join(outDir, site.name);
    if (existsSync(target)) throw new Error(`${site.name}: ${target} already exists in the website output (public/ or the app must not use /${site.name}/)`);
    cpSync(site.source, target, { recursive: true });
    const before = hashSite(site.source);
    const after = hashSite(target);
    if (after.combined !== before.combined) throw new Error(`${site.name}: the copy differs from ${site.source}`);
    copied.push({ name: site.name, files: Object.keys(after.files).length, sha256: after.combined });
  }
  const rootFiles = hashSite(websiteRoot);
  for (const file of Object.keys(rootFiles.files)) {
    if (file.includes('/')) throw new Error(`website-root: ${file}: only top-level files`);
    const target = path.join(outDir, file);
    if (existsSync(target)) throw new Error(`website-root: ${target} already exists in the website output`);
    copyFileSync(path.join(websiteRoot, file), target);
  }
  copied.push({ name: 'root', files: Object.keys(rootFiles.files).length, sha256: rootFiles.combined });
  return copied;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const site of copyStaticSites(path.resolve(process.cwd(), 'dist'))) {
    console.log(site.name === 'root' ? `website root files (robots.txt, sitemap.xml): ${site.files}, sha256 ${site.sha256}`
      : `static site /${site.name}/: ${site.files} files, sha256 ${site.sha256}`);
  }
}
