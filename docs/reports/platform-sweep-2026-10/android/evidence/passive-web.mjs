// Passive public GETs only. No cookies/auth headers, mutation, crawler or payloads.
// Records selected response metadata; never stores cookie values or response bodies.
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const headers = ['content-type', 'content-security-policy', 'content-security-policy-report-only', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'strict-transport-security', 'server', 'cache-control'];
const urls = ['https://app.rorasocial.com/', 'https://app.rorasocial.com/login', 'https://app.rorasocial.com/delete-account', 'https://rorasocial.com/'];
const pages = [];
for (const url of urls) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    const body = await response.text();
    const scripts = [...body.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(m => new URL(m[1], response.url).href);
    pages.push({ url, finalUrl: response.url, status: response.status, headers: Object.fromEntries(headers.map(h => [h, response.headers.get(h)])), bytes: Buffer.byteLength(body), sha256: createHash('sha256').update(body).digest('hex'), title: body.match(/<title>([^<]*)<\/title>/i)?.[1] || null, metaCspPresent: /http-equiv=["']Content-Security-Policy["']/i.test(body), scripts });
  } catch (error) { pages.push({ url, error: error.name }); }
}
const assets = [];
for (const url of [...new Set(pages.flatMap(p => p.scripts || []))]) {
  if (new URL(url).origin !== 'https://app.rorasocial.com') continue;
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const body = await response.text();
  const sourceMap = body.match(/sourceMappingURL=([^\s]+)/)?.[1] || null;
  assets.push({ url, status: response.status, bytes: Buffer.byteLength(body), sha256: createHash('sha256').update(body).digest('hex'), sourceMapReference: sourceMap });
}
const result = { at: new Date().toISOString(), method: 'passive unauthenticated GET', pages, referencedAssets: assets, limits: 'No authentication, browser execution, iframe exploit, API request or map-path guessing. Absence of a source-map reference does not prove no unreferenced map is deployed.' };
await writeFile(new URL('passive-web.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
