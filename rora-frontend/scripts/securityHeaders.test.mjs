import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
const global = config.headers.filter(row => row.source === '/(.*)');
const headers = Object.fromEntries(global[0]?.headers.map(row => [row.key.toLowerCase(), row.value]) || []);
const policy = Object.fromEntries(headers['content-security-policy'].split(';').map(row => {
  const [name, ...sources] = row.trim().split(/\s+/);
  return [name, sources];
}));

test('security response headers cover every path without changing deploy authorization', () => {
  assert.equal(global.length, 1);
  assert.equal(config.git.deploymentEnabled, false);
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.equal(headers['permissions-policy'], 'geolocation=(), payment=(), usb=()');
  assert.equal(headers['content-security-policy-report-only'], undefined);
});

test('executable content is same-origin; inline handlers, eval, framing and base rewriting stay denied', () => {
  assert.deepEqual(policy['script-src'], ["'self'"]);
  for (const key of ['default-src', 'script-src-attr', 'frame-src', 'object-src', 'base-uri', 'frame-ancestors']) {
    assert.deepEqual(policy[key], ["'none'"], key);
  }
  assert.deepEqual(policy['worker-src'], ["'self'"]);
  assert.deepEqual(policy['font-src'], ["'self'"]);
  assert.ok(!headers['content-security-policy'].includes('unsafe-eval'));
});

test('network allowances are constrained to application transports, never arbitrary HTTPS scripts or connections', () => {
  assert.deepEqual(policy['connect-src'], ["'self'", 'blob:', 'https://api.rorasocial.com', 'https://*.livekit.cloud', 'wss://*.livekit.cloud']);
  assert.deepEqual(policy['form-action'], ["'self'", 'https://api.rorasocial.com']);
  // Existing React/recipe styles and external image previews are deliberately distinct from scripts.
  assert.deepEqual(policy['style-src'], ["'self'", "'unsafe-inline'"]);
  assert.ok(policy['img-src'].includes('https:') && policy['img-src'].includes('blob:'));
  assert.ok(policy['media-src'].includes('https:') && policy['media-src'].includes('blob:'));
  assert.ok(!headers['permissions-policy'].includes('camera') && !headers['permissions-policy'].includes('microphone'));
});

test('association content types and legal/share routing retain their existing responsibilities', () => {
  for (const path of ['/.well-known/apple-app-site-association', '/apple-app-site-association', '/.well-known/assetlinks.json']) {
    const row = config.headers.find(entry => entry.source === path);
    assert.ok(row.headers.some(header => header.key === 'Content-Type' && header.value === 'application/json'));
  }
  for (const path of ['/terms', '/privacy', '/child-safety', '/delete-account', '/community-guidelines']) {
    assert.equal(config.rewrites.find(row => row.source === path)?.destination, `/public-legal${path}.html`);
  }
  // 2.2.19k S7: a third /s/ rule marks TikTok's crawler, which gets the plain link.
  assert.equal(config.rewrites.filter(row => row.source === '/s/:path*').length, 3);
  assert.equal(config.rewrites.at(-1).destination, '/index.html');
});

test('2.2.19z.16: /landing proxies the landing project\'s public production alias, just before the SPA catch-all', () => {
  // The landing (rora-landing, built with base /landing/) is served at rorasocial.com/landing; only these rules were
  // added, and the global CSP above is unchanged (the page needs nothing beyond 'self'). `/landing/:path*` does not match
  // the bare trailing slash on Vercel (measured on a preview), and landing.rorasocial.com/ redirects to /landing/.
  const landing = config.rewrites.filter(row => /^\/landing(?:\/|$)/.test(row.source));
  assert.deepEqual(landing, [
    { source: '/landing', destination: 'https://rora-landing-page.vercel.app/' },
    { source: '/landing/', destination: 'https://rora-landing-page.vercel.app/' },
    { source: '/landing/:path*', destination: 'https://rora-landing-page.vercel.app/:path*' },
  ]);
  assert.deepEqual(config.rewrites.slice(-4, -1), landing);
  assert.ok(!config.redirects.some(row => /landing/.test(JSON.stringify(row))));
});
