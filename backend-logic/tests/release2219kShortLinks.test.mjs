// Release 2.2.19k (owner brief S7, E1–E4; contract S7 "Hosts"): post., invite. and profile.rorasocial.com.
// Evaluates the ACTUAL rora-frontend/vercel.json in Vercel's order (redirects, then the filesystem, then rewrites;
// every `has` must match, no `missing` may match, the first match wins), and the server's short-link helpers.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {} } }));
const links = await import('../shareArch/shortLinks.js');

const root = new URL('../../rora-frontend/', import.meta.url);
const config = JSON.parse(readFileSync(new URL('vercel.json', root), 'utf8'));
const staticFile = (path) => existsSync(new URL(`public${path}`, root));

function sourcePattern(source) {
  if (source === '/s/:path*') return /^\/s\/(.+)/;
  return new RegExp(`^${source.replace(/\/:([A-Za-z]+)\*/g, '/(.*)').replace(/\/:([A-Za-z]+)(?=\()/g, '/').replace(/\/:([A-Za-z]+)/g, '/([^/]+)')}$`);
}
function names(source) {
  return [...source.matchAll(/\/:([A-Za-z]+)/g)].map((m) => m[1]);
}
function condition(item, request) {
  if (item.type === 'host') return new RegExp(`^(?:${item.value})$`).test(request.host);
  if (item.type === 'query') {
    const value = request.query[item.key];
    return value !== undefined && (item.value === undefined || new RegExp(`^(?:${item.value})$`).test(value));
  }
  const value = request.headers[item.key.toLowerCase()];
  return value !== undefined && (item.value === undefined || new RegExp(`^(?:${item.value})$`).test(value));
}
function applies(rule, request) {
  const match = sourcePattern(rule.source).exec(request.path);
  if (!match) return null;
  if (!(rule.has || []).every((item) => condition(item, request))) return null;
  if ((rule.missing || []).some((item) => condition(item, request))) return null;
  const params = Object.fromEntries(names(rule.source).map((name, i) => [name, match[i + 1]]));
  return rule.destination.replace(/\/:([A-Za-z]+)\*?/g, (whole, name) => (name in params ? `/${params[name]}` : whole));
}
/** What Vercel does with a request: { redirect, status } | { rewrite } | { static } | { site }. */
function serve(host, path, ua = '', query = {}) {
  const request = { host, path, query, headers: { 'user-agent': ua } };
  for (const rule of config.redirects || []) {
    const to = applies(rule, request);
    if (to) return { redirect: to, status: rule.permanent ? 308 : 307 };
  }
  if (staticFile(path)) return { static: path };
  for (const rule of config.rewrites) {
    const to = applies(rule, request);
    if (to) return to === '/index.html' ? { site: true } : { rewrite: to };
  }
  return { notFound: true };
}

const PEOPLE = {
  'iPhone Safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  'Android Chrome': 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'WhatsApp in-app': 'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 WhatsApp/2.24.1',
  'TikTok in-app': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 TikTok/47.1.0',
  'Instagram in-app': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 451.0.0.37.103',
  'no agent': '',
};
const CRAWLERS = {
  X: 'Twitterbot/1.0',
  Facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  iMessage: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0',
  Discord: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
  WhatsApp: 'WhatsApp/2.23.20.0 A',
  Pinterest: 'Pinterest/0.2 (+https://www.pinterest.com/bot.html)',
  Telegram: 'TelegramBot (like TwitterBot)',
};
const TIKTOK_BOT = 'Mozilla/5.0 (compatible; TikTokBot/1.0; +https://www.tiktok.com)';

describe('people are sent to the long link (308)', () => {
  test.each(Object.entries(PEOPLE))('%s', (_name, ua) => {
    expect(serve('post.rorasocial.com', '/3452', ua)).toEqual({ redirect: 'https://rorasocial.com/s/verse-post/3452', status: 308 });
    expect(serve('invite.rorasocial.com', '/my-verse', ua)).toEqual({ redirect: 'https://rorasocial.com/main/my-verse/preview', status: 308 });
    expect(serve('invite.rorasocial.com', '/Ab3dE6gH9k/my-verse', ua)).toEqual({ redirect: 'https://rorasocial.com/join/Ab3dE6gH9k', status: 308 });
    expect(serve('profile.rorasocial.com', '/some.user_1', ua)).toEqual({ redirect: 'https://rorasocial.com/s/profile/some.user_1', status: 308 });
  });
});

describe('crawlers get the card from the API', () => {
  test.each(Object.entries(CRAWLERS))('%s', (_name, ua) => {
    expect(serve('post.rorasocial.com', '/3452', ua)).toEqual({ rewrite: 'https://api.rorasocial.com/s/verse-post/3452?card=1' });
    expect(serve('invite.rorasocial.com', '/my-verse', ua)).toEqual({ rewrite: 'https://api.rorasocial.com/s/verse/my-verse?card=1' });
    expect(serve('invite.rorasocial.com', '/Ab3dE6gH9k/my-verse', ua)).toEqual({ rewrite: 'https://api.rorasocial.com/s/invite/Ab3dE6gH9k/my-verse?card=1' });
    expect(serve('profile.rorasocial.com', '/some.user_1', ua)).toEqual({ rewrite: 'https://api.rorasocial.com/s/profile/some.user_1?card=1' });
  });
  test('TikTok gets the plain link (marked for the card), on the short hosts and the old /s/ links', () => {
    expect(serve('post.rorasocial.com', '/3452', TIKTOK_BOT)).toEqual({ rewrite: 'https://api.rorasocial.com/s/verse-post/3452?card=1&ua=tiktok' });
    expect(serve('profile.rorasocial.com', '/some.user_1', TIKTOK_BOT)).toEqual({ rewrite: 'https://api.rorasocial.com/s/profile/some.user_1?card=1&ua=tiktok' });
    expect(serve('rorasocial.com', '/s/verse-post/3452', TIKTOK_BOT)).toEqual({ rewrite: 'https://api.rorasocial.com/s/verse-post/3452?card=1&ua=tiktok' });
  });
});

describe('everything else on a short host goes to rorasocial.com; the association files stay', () => {
  const hosts = ['post.rorasocial.com', 'invite.rorasocial.com', 'profile.rorasocial.com'];
  test.each(hosts)('%s', (host) => {
    for (const ua of [...Object.values(PEOPLE), ...Object.values(CRAWLERS)]) {
      expect(serve(host, '/', ua)).toEqual({ redirect: 'https://rorasocial.com', status: 308 });
      expect(serve(host, '/.well-known/assetlinks.json', ua)).toEqual({ static: '/.well-known/assetlinks.json' });
      expect(serve(host, '/.well-known/apple-app-site-association', ua)).toEqual({ rewrite: '/.well-known/aasa/short.json' });
      expect(serve(host, '/apple-app-site-association', ua)).toEqual({ rewrite: '/.well-known/aasa/short.json' });
      expect(serve(host, '/a/b/c', ua)).toEqual({ redirect: 'https://rorasocial.com', status: 308 });
    }
    expect(serve('post.rorasocial.com', '/not-a-number', PEOPLE['iPhone Safari'])).toEqual({ redirect: 'https://rorasocial.com', status: 308 });
    expect(serve('invite.rorasocial.com', '/short/my-verse', PEOPLE['iPhone Safari'])).toEqual({ redirect: 'https://rorasocial.com', status: 308 });
  });
});

describe('rorasocial.com is unchanged', () => {
  test('its association file is the same bytes, served at both paths; app links and the site work as before', () => {
    // The reviewed W06 bytes (association-2026-11-04.1), the same pin as rora-frontend/tests/contracts/sweep225Associations.
    const served = readFileSync(new URL('public/.well-known/aasa/main.json', root));
    expect(createHash('sha256').update(served).digest('hex')).toBe('ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2');
    for (const host of ['rorasocial.com', 'app.rorasocial.com', 'www.rorasocial.com']) {
      expect(serve(host, '/.well-known/apple-app-site-association')).toEqual({ rewrite: '/.well-known/aasa/main.json' });
      expect(serve(host, '/apple-app-site-association')).toEqual({ rewrite: '/.well-known/aasa/main.json' });
      expect(serve(host, '/.well-known/assetlinks.json')).toEqual({ static: '/.well-known/assetlinks.json' });
      expect(serve(host, '/3452', PEOPLE['iPhone Safari'])).toEqual({ site: true });
      expect(serve(host, '/s/verse-post/3452', CRAWLERS.Discord)).toEqual({ rewrite: 'https://api.rorasocial.com/s/verse-post/3452?card=1' });
      expect(serve(host, '/s/verse-post/3452', PEOPLE['iPhone Safari'])).toEqual({ site: true });
    }
  });
  test('the short hosts claim every path but "/" and the association files, for the same app', () => {
    const main = JSON.parse(readFileSync(new URL('public/.well-known/aasa/main.json', root), 'utf8'));
    const short = JSON.parse(readFileSync(new URL('public/.well-known/aasa/short.json', root), 'utf8'));
    expect(short.applinks.details[0].appIDs).toEqual(main.applinks.details[0].appIDs);
    const components = short.applinks.details[0].components;
    expect(components.slice(0, 3).every((c) => c.exclude === true)).toBe(true);
    expect(components.map((c) => c['/'])).toEqual(['/', '/.well-known/*', '/apple-app-site-association', '/*']);
  });
});

describe('the server side', () => {
  beforeEach(() => { links.pinShortLinksForTests(null); links.resetShortLinkProbe(); });
  afterEach(() => { links.pinShortLinksForTests(false); links.resetShortLinkProbe(); });
  test('invite tokens are 10 characters of [A-Za-z0-9] and do not repeat', () => {
    const seen = new Set();
    for (let i = 0; i < 2000; i += 1) {
      const token = links.generateShortInviteToken();
      expect(token).toMatch(/^[A-Za-z0-9]{10}$/);
      seen.add(token);
    }
    expect(seen.size).toBe(2000);
  });
  test('the links, and nothing malformed', () => {
    expect(links.postShortUrl('3452')).toBe('https://post.rorasocial.com/3452');
    expect(links.postShortUrl('0x1')).toBeNull();
    expect(links.verseShortUrl('My-Verse')).toBe('https://invite.rorasocial.com/my-verse');
    expect(links.verseShortUrl('-bad')).toBeNull();
    expect(links.inviteShortUrl('Ab3dE6gH9k', 'my-verse')).toBe('https://invite.rorasocial.com/Ab3dE6gH9k/my-verse');
    expect(links.inviteShortUrl('a'.repeat(43), 'my-verse')).toBeNull();
    expect(links.profileShortUrl('@some.user_1')).toBe('https://profile.rorasocial.com/some.user_1');
    expect(links.profileShortUrl('no spaces')).toBeNull();
  });
  test('short links are handed out only once all three hosts serve the association file AND the short-link rules', async () => {
    const assoc = { status: 200, json: async () => [{ target: { package_name: 'com.rorasocial.app' } }] };
    const redirect = { status: 308, headers: { get: (name) => (name === 'location' ? 'https://rorasocial.com/' : null) } };
    const live = vi.fn(async (url) => (url.endsWith('/.well-known/assetlinks.json') ? assoc : redirect));
    expect(await links.shortLinksLive({ fetchImpl: live })).toBe(true);
    expect(live).toHaveBeenCalledTimes(6);
    links.resetShortLinkProbe();
    // DNS live but the website deploy with the rules not yet out: the bare host answers the site (200).
    const beforeDeploy = vi.fn(async (url) => (url.endsWith('/.well-known/assetlinks.json') ? assoc : { status: 200, headers: { get: () => null } }));
    expect(await links.shortLinksLive({ fetchImpl: beforeDeploy })).toBe(false);
    links.resetShortLinkProbe();
    const oneDown = vi.fn(async (url) => (url.startsWith('https://profile.') ? { status: 404, json: async () => null } : live(url)));
    expect(await links.shortLinksLive({ fetchImpl: oneDown })).toBe(false);
    links.resetShortLinkProbe();
    expect(await links.shortLinksLive({ fetchImpl: async () => { throw new Error('ENOTFOUND'); } })).toBe(false);
    links.pinShortLinksForTests(false);
    expect(await links.shortLinksLive({ fetchImpl: live })).toBe(false);
  });
});
